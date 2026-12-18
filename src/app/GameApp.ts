import * as THREE from 'three';
import { ClockAccumulator } from '../sim/clock';
import {
  apply,
  createInitialState,
  step,
  type GameState,
  type SimState,
} from '../sim/state';
import { AUTONOMY_LABELS } from '../sim/autonomy';
import type { NeedKey } from '../sim/needs';
import { findObjectType, findPlaced, FLOOR_H, HOUSE, isOnFloor } from '../sim/objects';
import { serializeState } from '../sim/serialize';
import { SOCIAL_ACTIONS, getRelation, palier } from '../sim/relations';
import { REWARDS } from '../sim/rewards';
import { saveAutosave } from '../save/db';
import { detectQuality } from '../render/quality';
import { GameRenderer } from '../render/renderer';
import { OrbitCamera } from '../render/camera';
import { LotView } from '../render/lotView';
import { SimView } from '../render/simView';
import { Hud } from '../ui/hud';

/** Orchestration : horloge → état pur → vue (lecture) → rendu si « sale ».
 *  Dirty flag : on ne redessine que si le temps a avancé, la caméra bouge,
 *  un avatar bouge ou la coupe du toit change (docs/02 §3). */

const AUTOSAVE_INTERVAL_MS = 30_000;

/** Ce que change chaque niveau d'autonomie (toast du cycle). */
const AUTO_TOASTS = [
  'Autonomie Basse — seulement si critique',
  'Autonomie Moyenne — il choisit seul',
  'Autonomie Haute — il s’amuse tout seul',
] as const;

export class GameApp {
  readonly state: GameState;
  private readonly gameRenderer: GameRenderer;
  private readonly cameraCtl: OrbitCamera;
  private readonly lot: LotView;
  private readonly simViews: SimView[];
  /** Sim focalisé : HUD, taps et caméra le suivent. */
  private get focusSim(): SimState {
    return this.state.sims.find((s) => s.id === this.state.focus) ?? this.state.sims[0]!;
  }
  private readonly hud: Hud;
  private readonly acc = new ClockAccumulator();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private dirty = true;
  private rafId = 0;
  private lastTs = 0;
  private running = false;
  private lastSaveTs = 0;
  private cutActive = false;
  /** Dernière zone connue d'Alex (dedans/dehors) — le suivi de caméra
   *  ne se déclenche qu'au CHANGEMENT (retour7d). */
  private lastInside = false;
  private disposed = false;
  /** Objet de la feuille d'action ouverte (pour l'anneau de sélection). */
  private sheetObjId: string | null = null;
  private lastFocusKey: string | null = null;

  private toast: HTMLElement | null = null;
  private toastTimer = 0;
  /** R2 · suivi de satisfaction du Sim focalisé (toast de souhait). */
  private lastSatKey = '';
  private lastSat = 0;

  constructor(
    canvas: HTMLCanvasElement,
    hudRoot: HTMLElement,
    restored: GameState | null = null,
    seed = Date.now() % 2147483647,
  ) {
    const quality = detectQuality();
    // Le jeu démarre sur un foyer de2 Sims (M2 multitâche / M3 foyers).
    this.state = restored ?? createInitialState(seed, 'Alex', 2);
    this.gameRenderer = new GameRenderer(canvas, quality);
    this.cameraCtl = new OrbitCamera(this.gameRenderer.camera, canvas, {
      // Cadrage initial sur le foyer : pivot/zoom entre les deux Sims.
      targetX: this.state.sims.reduce((a, s) => a + s.x, 0) / this.state.sims.length,
      targetZ: this.state.sims.reduce((a, s) => a + s.z, 0) / this.state.sims.length,
      distance: 17,
      azimuth: Math.PI / 4,
      polar: 1.12,
    });
    this.cameraCtl.followSim = true;
    this.cameraCtl.onChange = () => this.requestRender();
    this.cameraCtl.onTap = (nx, ny) => this.handleTap(nx, ny);
    this.lot = new LotView(
      this.gameRenderer.scene,
      this.gameRenderer.sun,
      this.gameRenderer.hemi,
      this.state.objects,
    );
    this.simViews = this.state.sims.map(
      (s) => new SimView(this.gameRenderer.scene, s, this.state.objects),
    );
    this.hud = new Hud(hudRoot);
    this.hud.onSpeedChange = (speed) => {
      apply(this.state, { type: 'setSpeed', speed });
      this.hud.update(this.state);
      this.requestRender();
      // Le cycle se voit : dire la vitesse évite le « il bouge tout seul ».
      this.showToast(`Vitesse : ${['Pause', '×1', '×2', '×3'][speed]}`, 1600);
    };
    // ✕ de la ligne d'action : annule SEULEMENT l'action en cours, la file
    // continue (comportement Sims). Les pastilles s'annulent une à une.
    this.hud.onCancelCurrent = () => {
      const sim = this.focusSim;
      if (sim) apply(this.state, { type: 'cancelCurrentAction', simId: sim.id });
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.onRemoveQueued = (objectId, actionId) => {
      const sim = this.focusSim;
      if (sim) apply(this.state, { type: 'removeQueuedAction', simId: sim.id, objectId, actionId });
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.onRemoveQueuedMove = (x, z) => {
      const sim = this.focusSim;
      if (sim) apply(this.state, { type: 'removeQueuedMove', simId: sim.id, x, z });
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.onRemoveQueuedSocial = (actionId, targetId) => {
      const sim = this.focusSim;
      if (sim) apply(this.state, { type: 'removeQueuedSocial', simId: sim.id, actionId, targetId });
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.onCancelSocial = () => {
      const sim = this.focusSim;
      if (sim) apply(this.state, { type: 'cancelSocial', simId: sim.id });
      this.hud.update(this.state);
      this.requestRender();
    };
    // Tap sur une pastille / « +N » / conversation → FEUILLE de liste
    // (retour : « un tap sur la file ouvre la liste »).
    this.hud.onFileTap = () => this.hud.showFileSheet();
    // Panneaux ouverts (liste/anneaux) → la caméra remonte la maison.
    this.hud.onPanelChange = () => this.syncScenePan();
    // Portrait tapé : basculer le foyer sur l'autre Sim.
    this.hud.onSwitchSim = (simId) => {
      apply(this.state, { type: 'setFocus', simId });
      const nom = this.state.sims.find((s) => s.id === simId)?.nom ?? '';
      this.hud.update(this.state);
      this.requestRender();
      this.showToast(`Vous suivez ${nom}`, 1600);
    };
    // Étape1 · tap sur un besoin : le Sim va le remplir — l'objet (ou le
    // Sim) le plus proche qui comble ce besoin ; sinon un message court.
    this.hud.onNeedTap = (key) => this.satisfaireBesoin(key);
    // Étape2 · « Passer » un souhait : remplacement immédiat (croix TS4).
    this.hud.onPassWish = (wishId) => {
      apply(this.state, { type: 'passWish', simId: this.focusSim.id, wishId });
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.onSheetClose = () => {
      this.sheetObjId = null;
    };
    // Ligne « Autonomie » : cycle des niveaux (basse → moyenne → haute).
    this.hud.onAutonomyTap = () => {
      const niveau = ((this.state.autonomyLevel + 1) % 3) as 0 | 1 | 2;
      apply(this.state, { type: 'setAutonomyLevel', level: niveau });
      this.hud.update(this.state);
      this.requestRender();
      this.showToast(AUTO_TOASTS[niveau], 2600);
    };
    this.hud.onCenterSim = () => {
      this.cameraCtl.centerOnSim();
      this.requestRender();
    };
    // R2-2 · boutique : l'achat passe par apply (toutes les gardes sont
    // dedans), le toast confirme ; la feuille se rafraîchit via sa
    // signature dans Hud.update.
    this.hud.onBuyReward = (rewardId) => {
      const sim = this.focusSim;
      apply(this.state, { type: 'buyReward', simId: sim.id, rewardId });
      const r = REWARDS.find((x) => x.id === rewardId);
      if (r) {
        this.showToast(
          r.kind === 'trait'
            ? `${r.label} débloqué · −${r.cout} pts`
            : `${r.label} acheté · −${r.cout} pts`,
          2600,
        );
      }
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.update(this.state);
    this.lot.updateLighting(this.state.clock.minuteOfDay);
    this.lot.updateCutaway(this.gameRenderer.camera, isSimInside(this.state));
    this.cutActive = this.lot.cutawayActive;
  }

  // ------------------------------------------------------------------ taps

  /** Tap sur la scène : objet interactif → feuille d'actions ; sol → déplacement. */
  /** La scène remonte pendant qu'un bloc est ouvert, revient à la fermeture. */
  private syncScenePan(): void {
    // Spéc étape7 : plus de transform CSS — la caméra se décale via
    // OrbitCamera.setViewLift (setViewOffset après lissage de update()).
    const canvas = document.getElementById('game-canvas');
    const lift = this.hud.blockLift();
    if (canvas) canvas.dataset.viewLift = String(lift); // traçable côté QA
    this.cameraCtl.setViewLift(lift);
  }

  private handleTap(nx: number, ny: number): void {
    // Spéc étape5 : bloc déroulé → le PREMIER tap sur la scène ne fait
    // QUE refermer (jamais transmis : ni déplacement, ni ouverture).
    if (this.hud.closeBlockIfOpen()) return;
    // Panneaux sociaux/objets : on ferme d'abord, on ne déplace pas
    // (retour v59 : « un tap sur la scène referme »).
    const panneauOuvert =
      !!document.querySelector('.social-card') ||
      !!document.querySelector('.object-sheet:not([hidden])');
    this.hideToast();
    this.hud.hideObjectSheet();
    this.hud.hideSocialCard();
    this.ndc.set(nx, ny);
    this.raycaster.setFromCamera(this.ndc, this.gameRenderer.camera);
    const targets = [...this.lot.tapTargets(this.cutActive), ...this.simViews.map((v) => v.group)];
    const hits = this.raycaster.intersectObjects(targets, true);
    // Garde-fou : on ignore tout ce qui est invisible (le raycaster three.js ne
    // le fait pas) — un toit/mur masqué ne doit jamais absorber un tap.
    const hit = hits.find((h) => {
      let o: THREE.Object3D | null = h.object;
      while (o) {
        if (!o.visible) return false;
        o = o.parent;
      }
      return true;
    });
    if (!hit) return;

    // Remonte la chaîne de parents pour trouver le sens du tap
    let obj: THREE.Object3D | null = hit.object;
    let objectId: string | undefined;
    let ground = false;
    let door = false;
    let ignored = false;
    while (obj) {
      if (obj.userData.isSim === true) {
        const id = obj.userData.simId;
        if (typeof id === 'string') {
          if (id === this.state.focus) {
            // Soi-même → recentrer la caméra (comportement d'origine).
            this.cameraCtl.centerOnSim();
            this.requestRender();
            return;
          }
          // Un AUTRE Sim → PETITE CARTE ANCRÉE (retour : la scène reste
          // visible, on voit l'interaction se jouer).
          const acteur = this.focusSim;
          const cible = this.state.sims.find((s) => s.id === id);
          if (!cible) return;
          this.sheetObjId = null;
          const ouvrir = (delta: { amitie: number; romance: number } | null) => {
            const rel = getRelation(this.state.relationships, acteur.id, cible.id);
            // Tête du Sim projetée à l'écran = ancre de la carte.
            const head = new THREE.Vector3(cible.x, 2.1, cible.z).project(this.gameRenderer.camera);
            const anchor =
              head.z < 1
                ? {
                    x: Math.round((head.x * 0.5 + 0.5) * window.innerWidth),
                    y: Math.round((-head.y * 0.5 + 0.5) * window.innerHeight),
                  }
                : { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2) };
            this.hud.showSocialCard({
              anchor,
              target: { id: cible.id, nom: cible.nom, emotion: cible.emotion },
              palier: palier(rel),
              rel: rel ?? { amitie: 0, romance: 0 },
              delta,
              onPick: (actionId) => {
                const action = SOCIAL_ACTIONS.find((a) => a.id === actionId);
                if (!action) return;
                const qAvant = acteur.queue.length;
                const relAvant = getRelation(this.state.relationships, acteur.id, cible.id);
                apply(this.state, {
                  type: 'socialInteract',
                  actorId: acteur.id,
                  targetId: cible.id,
                  actionId,
                });
                this.hud.update(this.state);
                this.requestRender();
                if (acteur.queue.length > qAvant) {
                  // Déjà en conversation → EN FILE, comme les actions (TS4).
                  this.showToast(`En file : ${action.label} · ${cible.nom}`, 2400);
                  ouvrir(null);
                  return;
                }
                const relApres = getRelation(this.state.relationships, acteur.id, cible.id);
                // Retour auto-explicite : axe + valeur signée + palier.
                const dA = Math.round((relApres?.amitie ?? 0) - (relAvant?.amitie ?? 0));
                const dR = Math.round((relApres?.romance ?? 0) - (relAvant?.romance ?? 0));
                const parties: string[] = [];
                if (dA !== 0) parties.push(`amitié ${dA > 0 ? '+' : ''}${dA}`);
                if (dR !== 0) parties.push(`romance ${dR > 0 ? '+' : ''}${dR}`);
                const pAp = palier(relApres);
                const fin = pAp !== palier(relAvant) ? ` — ${pAp} !` : '';
                this.showToast(
                  `${action.label} · ${cible.nom} : ${parties.join(' · ') || 'sans effet'}${fin}`,
                  2800,
                );
                // La carte reste ouverte : on VOIT le +/− sur les barres et
                // le visage changer (réaction visible).
                ouvrir({ amitie: dA, romance: dR });
              },
            });
          };
          // Carte ouverte → la caméra recentre sur les DEUX Sims (spec
          // mobile) : l'ancre est projetée juste après, sur la bonne vue.
          this.cameraCtl.centerBetween(acteur, cible);
          ouvrir(null);
          return;
        }
        this.cameraCtl.centerOnSim();
        this.requestRender();
        return;
      }
      if (typeof obj.userData.objId === 'string') {
        objectId = obj.userData.objId;
        break;
      }
      if (obj.userData.isGround === true) {
        ground = true;
        break;
      }
      if (obj.userData.door === true) {
        door = true;
        break;
      }
      if (obj.userData.ignore === true) {
        ignored = true;
        break;
      }
      obj = obj.parent;
    }

    if (objectId) {
      const placed = findPlaced(this.state.objects, objectId);
      if (!placed) return;
      const type = findObjectType(placed.typeId);
      if (type.actions.length === 0) return;
      this.sheetObjId = objectId;
      this.hud.showObjectSheet(
        type.label,
        type.actions.map((a) => ({ id: a.id, label: a.label, durationMin: a.durationMin, icon: a.icon })),
        (actionId) => {
          apply(this.state, { type: 'enqueueAction', simId: this.focusSim.id, objectId, actionId });
          this.hud.hideObjectSheet();
          this.hud.update(this.state);
          this.requestRender();
        },
      );
      return;
    }
    if (door) {
      // Porte = seuil clair : on touche la porte, on entre (ou on sort).
      // Marqueur SEUL — pas de popup (info inutile, retour6v QC/UX).
      const sim = this.focusSim;
      const dansMaison =
        sim.x >= HOUSE.x1 &&
        sim.x <= HOUSE.x2 &&
        sim.z >= HOUSE.z1 &&
        sim.z <= HOUSE.z2 &&
        sim.z <= -2.6; // sous le front avant (le perron compte dehors)
      const cible = dansMaison ? { x: -6, z: -1.6 } : { x: -6, z: -4.6 };
      apply(this.state, { type: 'moveSimTo', simId: sim.id, x: cible.x, z: cible.z });
      this.lot.showTapMarker(cible.x, cible.z, FLOOR_H + 0.06);
      this.hud.update(this.state);
      this.requestRender();
      return;
    }
    if (ground) {
      if (panneauOuvert) return; // fermé ici → pas de déplacement
      // Deux plans possibles : le haut de la dalle (FLOOR_H) ou le jardin (0).
      // On teste d'abord la dalle — un tap dans la maison vise le plancher,
      // pas le terrain dessous (sinon décalage selon l'angle de caméra).
      const plane = (py: number): { x: number; z: number } | null => {
        const dy = this.raycaster.ray.direction.y;
        if (Math.abs(dy) < 1e-6) return null;
        const t = (py - this.raycaster.ray.origin.y) / dy;
        if (t < 0) return null;
        return {
          x: this.raycaster.ray.origin.x + this.raycaster.ray.direction.x * t,
          z: this.raycaster.ray.origin.z + this.raycaster.ray.direction.z * t,
        };
      };
      const haut = plane(FLOOR_H);
      const surDalle = haut !== null && isOnFloor(haut.x, haut.z);
      const pt = surDalle ? haut : plane(0);
      if (!pt) return;
      apply(this.state, { type: 'moveSimTo', simId: this.focusSim.id, x: pt.x, z: pt.z });
      this.lot.showTapMarker(pt.x, pt.z, (surDalle ? FLOOR_H : 0) + 0.06);
      this.hud.update(this.state);
      this.requestRender();
      return;
    }
    void ignored; // mur/toit/ décor : on n'a rien fait, c'est voulu
  }

  // ------------------------------------------------------------------ toasts

  /** R2 · retour de souhait : la satisfaction du Sim focalisé a bougé →
   *  toast. Le changement vient de step() (réalisation automatique). */
  private wishToast(): void {
    const sim = this.focusSim;
    if (this.lastSatKey !== sim.id) {
      this.lastSatKey = sim.id;
      this.lastSat = sim.satisfaction;
      return;
    }
    if (sim.satisfaction > this.lastSat) {
      this.showToast(`Souhait réalisé · +${sim.satisfaction - this.lastSat}`, 2600);
    }
    this.lastSat = sim.satisfaction;
  }

  /** Étape1 : tap sur un besoin → l'objet (ou le Sim) le plus proche qui
   *  comble ce besoin ; sinon un message court. */
  private satisfaireBesoin(key: NeedKey): void {
    const sim = this.focusSim;
    const msgs: Record<NeedKey, string> = {
      faim: 'Pas de nourriture ici',
      social: 'Personne à qui parler',
      vessie: 'Pas de toilettes ici',
      divertissement: "Rien pour s'amuser ici",
      hygiene: 'Pas de douche ici',
      energie: 'Pas de lit ici',
    };
    if (key === 'social') {
      let best: SimState | null = null;
      let bestD = Infinity;
      for (const s of this.state.sims) {
        if (s.id === sim.id) continue;
        const d = Math.hypot(s.x - sim.x, s.z - sim.z);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      if (!best) {
        this.showToast(msgs.social, 2000);
        return;
      }
      apply(this.state, {
        type: 'socialInteract',
        actorId: sim.id,
        targetId: best.id,
        actionId: 'discuter',
      });
      this.hud.update(this.state);
      this.requestRender();
      return;
    }
    let bestId = '';
    let bestAct = '';
    let bestD = Infinity;
    for (const o of this.state.objects) {
      const type = findObjectType(o.typeId);
      let gain = 0;
      let act = '';
      for (const a of type.actions) {
        const g = a.effects[key] ?? 0;
        if (g > gain) {
          gain = g;
          act = a.id;
        }
      }
      if (gain <= 0) continue;
      const d = Math.hypot(o.x - sim.x, o.z - sim.z);
      if (d < bestD) {
        bestD = d;
        bestId = o.id;
        bestAct = act;
      }
    }
    if (!bestId) {
      this.showToast(msgs[key], 2000);
      return;
    }
    apply(this.state, { type: 'enqueueAction', simId: sim.id, objectId: bestId, actionId: bestAct });
    this.hud.update(this.state);
    this.requestRender();
  }

  showToast(text: string, durationMs = 4200): void {
    if (!this.toast) {
      this.toast = document.createElement('div');
      this.toast.className = 'toast';
      document.getElementById('app')?.append(this.toast);
    }
    this.toast.textContent = text;
    this.toast.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.hideToast(), durationMs);
  }

  hideToast(): void {
    window.clearTimeout(this.toastTimer);
    this.toast?.classList.remove('visible');
  }

  // ------------------------------------------------------------------ cycle

  /** Sauvegarde immédiate (appelée à la mise en arrière-plan). */
  saveNow(): void {
    try {
      const json = serializeState(this.state);
      void saveAutosave(json).catch((err) => console.warn('autosave échouée', err));
      this.lastSaveTs = performance.now();
    } catch (err) {
      console.warn('serialisation impossible', err);
    }
  }

  requestRender(): void {
    this.dirty = true;
  }

  start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.lastTs = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  resize(): void {
    this.gameRenderer.resize();
    this.requestRender();
  }

  private frame = (ts: number): void => {
    if (!this.running) return;
    const dtMs = this.lastTs ? ts - this.lastTs : 16;
    this.lastTs = ts;
    const dt = Math.min(dtMs / 1000, 0.1);

    // 1. Simulation
    const simMinutes = this.acc.tick(dtMs, this.state.speed);
    if (simMinutes > 0) {
      step(this.state, simMinutes);
      this.wishToast(); // R2 : toast si un souhait vient de se réaliser
      this.hud.update(this.state);
      this.lot.updateLighting(this.state.clock.minuteOfDay); // le soleil tourne → ombres à refaire
      this.lot.advanceTime(simMinutes);
      this.gameRenderer.markShadowsDirty();
      this.dirty = true;
    }

    // 2. Caméra + avatar + coupe du toit
    const simCam = this.focusSim;
    this.cameraCtl.setFocus(simCam.x, simCam.z);
    // Suivi doux à chaque changement de pièce : Alex entre/sort de la
    // maison → la caméra glisse vers lui ; le premier geste du joueur
    // reprend la main (comme le bouton cible).
    const dansMaison = isSimInside(this.state);
    if (dansMaison !== this.lastInside) {
      this.lastInside = dansMaison;
      this.cameraCtl.centerOnSim();
    }
    if (this.cameraCtl.update(dt)) this.dirty = true;
    // Sol surélevé (dalle/perron) vs jardin : le Sim monte/descend amorti.
    for (const vue of this.simViews) {
      const s = this.state.sims.find((x) => x.id === vue.simId);
      if (!s) continue;
      vue.setGroundY(isOnFloor(s.x, s.z) ? FLOOR_H : 0);
      if (vue.sync(s, dt)) {
        this.dirty = true;
        this.gameRenderer.markShadowsDirty(); // chaque Sim projette une ombre
      }
    }
    // La coupe doit être resynchronisée CHAQUE frame : c'est elle qui décide
    // si les murs/toit participent aux taps (sinon les taps dans la maison
    // sont absorbés par des murs devenus invisibles).
    if (this.lot.updateCutaway(this.gameRenderer.camera, isSimInside(this.state))) {
      this.dirty = true;
      this.gameRenderer.markShadowsDirty(); // toit/murs apparaissent/disparaissent
    }
    this.cutActive = this.lot.cutawayActive;

    // Porte d'entrée : s'ouvre à l'approche du Sim, se referme derrière.
    if (simCam && this.lot.updateDoor(dt, simCam.x, simCam.z)) {
      this.dirty = true;
      this.gameRenderer.markShadowsDirty();
    }

    // 2bis. Feedback : anneau vert sur l'objet focalisé + marqueur du tap
    const sim0 = this.focusSim;
    const focusId = this.sheetObjId ?? sim0.current?.objectId ?? sim0.pending?.objectId ?? null;
    if (focusId !== this.lastFocusKey) {
      this.lastFocusKey = focusId;
      const placed = focusId ? findPlaced(this.state.objects, focusId) : null;
      const type = placed ? findObjectType(placed.typeId) : null;
      const changed = this.lot.setSelection(
        placed && type
          ? { x: placed.x, z: placed.z, w: type.w, d: type.d, typeId: placed.typeId }
          : null,
      );
      if (changed) this.dirty = true;
    }
    if (this.lot.tickTapMarker(ts)) this.dirty = true;

    // 3. Rendu conditionnel
    if (this.dirty) {
      this.dirty = false;
      this.gameRenderer.render();
    }

    // 4. Autosave périodique (réelle, pas jeu)
    if (this.lastSaveTs === 0) this.lastSaveTs = ts;
    if (ts - this.lastSaveTs > AUTOSAVE_INTERVAL_MS) this.saveNow();

    this.rafId = requestAnimationFrame(this.frame);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.hideToast();
    this.toast?.remove();
    this.cameraCtl.dispose();
    for (const vue of this.simViews) vue.dispose(this.gameRenderer.scene);
    this.lot.dispose();
    this.gameRenderer.dispose();
  }
}

function isSimInside(state: GameState): boolean {
  // Coupe du toit : strictement dans l'emprise des murs (pas sur le perron).
  // Un SEUL Sim à l'intérieur suffit à couper (il faut voir la pièce).
  return state.sims.some(
    (sim) => sim.x > HOUSE.x1 && sim.x < HOUSE.x2 && sim.z > HOUSE.z1 && sim.z < HOUSE.z2,
  );
}

