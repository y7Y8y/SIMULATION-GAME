/** HUD : horloge, vitesses, portrait, 8 besoins, émotion, ligne d'action
 *  (libellé + progression + ✕ + pastilles de file) et feuille d'actions.
 *  DOM pur — lecture de l'état uniquement (docs/03 §3).
 *  Mises à jour différées : on ne touche au DOM que si une valeur affichée
 *  change. Zéro emoji : glyphes vectoriels dessinés (identité du jeu,
 *  disposition inspirée des Sims 4 — voir docs/05 D18). */

import { formatTime } from '../sim/clock';
import { NEED_KEYS, needState, type NeedKey } from '../sim/needs';
import type { GameState, SimState } from '../sim/state';
import { findObjectType, findPlaced } from '../sim/objects';
import { traitLabel } from '../sim/traits';
import { AUTONOMY_LABELS } from '../sim/autonomy';
import { GLYPHS, NEED_ICON } from './glyphs';
import { EMOTION_COLORS, EMOTION_LABELS, faceSvg } from './emotionStyle';
import { CATEGORIES, SOCIAL_ACTIONS, actionDebloquee } from '../sim/relations';
import type { Emotion } from '../sim/mood';

/** Clé de signature dédiée à la ligne d'indice (4b) dans lastNeeds. */
const HINT_SIG = '__indice';

const NEED_LABELS: Record<NeedKey, string> = {
  faim: 'Faim',
  vessie: 'Vessie',
  energie: 'Énergie',
  social: 'Social',
  divertissement: 'Jeu',
  hygiene: 'Hygiène',
  confort: 'Confort',
  environnement: 'Décor',
};

/** Pastille de vitesse : le cycle Pause → ×1 → ×2 → ×3 → Pause. */
const SPEED_LABELS: readonly string[] = ['Pause', '×1', '×2', '×3'];

const SUN_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="4.4" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="2.5" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="21.5" y2="12"/><line x1="5.3" y1="5.3" x2="7" y2="7"/><line x1="17" y1="17" x2="18.7" y2="18.7"/><line x1="17" y1="7" x2="18.7" y2="5.3"/><line x1="5.3" y1="18.7" x2="7" y2="17"/></g></svg>';
const MOON_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6 7.2 7.2 0 1 0 20.4 14.6z" fill="currentColor"/></svg>';
/** Cible caméra : viseur photo (4 coins + point central) — pas de
 *  réticule de jeu de guerre. */
const FOCUS_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
  '<path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4H8.5M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3"/>' +
  '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/></svg>';

/** Anneau de durée type Sims 4 : cercle qui se remplit dans le sens horaire
 *  autour du glyphe de l'action en cours (recherche docs/05 D20). */
const RING_C = 2 * Math.PI * 13; // circonférence (r = 13)
const RING_SVG =
  '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">' +
  '<circle cx="16" cy="16" r="13" fill="none" stroke="rgba(255,255,255,0.30)" stroke-width="3"/>' +
  `<circle class="ring-fill" cx="16" cy="16" r="13" fill="none" stroke="#3ecf8e" stroke-width="3" stroke-linecap="round" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}" transform="rotate(-90 16 16)"/>` +
  '</svg>';

/** Anneau de besoin (4c) : r = 22 → circonférence 138,2 — remplissage
 *  par stroke-dasharray, piste blanc 12 %, départ en haut (-90°). */
const NEED_RING_C = 138.2;
const NEED_RING_SVG =
  '<svg viewBox="0 0 52 52" width="36" height="36" aria-hidden="true">' +
  '<circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4"/>' +
  `<circle class="need-fill" cx="26" cy="26" r="22" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 ${NEED_RING_C}" transform="rotate(-90 26 26)"/>` +
  '</svg>';

export interface ActionChoice {
  id: string;
  label: string;
  durationMin: number;
  /** Clé de glyphe (GLYPHS) — jamais un emoji. */
  icon?: string | undefined;
}

/** Petite carte sociale ancrée au Sim (retour : la scène reste visible). */
export interface SocialCardOpts {
  /** Position écran (px) de la tête du Sim — ancre de la carte. */
  anchor: { x: number; y: number };
  target: { id: string; nom: string; emotion: Emotion };
  palier: string;
  rel: { amitie: number; romance: number };
  /** Delta du dernier geste — s'affiche en +/− sur les barres. */
  delta: { amitie: number; romance: number } | null;
  onPick: (actionId: string) => void;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly dayEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly clockIcon: HTMLElement;
  private readonly speedPillEl: HTMLElement;
  private readonly emotionEl: HTMLElement;
  private readonly faceEl: HTMLElement;
  private readonly autoRow: HTMLButtonElement;
  private readonly nameEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly grabEl: HTMLElement;
  private readonly needRows = new Map<NeedKey, HTMLElement>();
  private readonly needFills = new Map<NeedKey, SVGElement>();
  private readonly actionLine: HTMLElement;
  private readonly actionPillEl: HTMLElement;
  private readonly objectSheet: HTMLElement;
  private readonly objectSheetName: HTMLElement;
  private readonly objectSheetList: HTMLElement;
  private readonly traitsEl: HTMLElement;
  private readonly faceBtn: HTMLButtonElement;
  private readonly faceCount: HTMLElement;
  /** Dernier Sim focalisé : toute bascule rejoue le bloc Sim complet. */
  private lastFocus = '';
  private socialCard: HTMLElement | null = null;
  private socialBackdrop: HTMLElement | null = null;
  private socialOpts: SocialCardOpts | null = null;
  private socialTab = 'amical';

  onSpeedChange: ((speed: 0 | 1 | 2 | 3) => void) | null = null;
  /** ✕ de la ligne : annule UNIQUEMENT l'action en cours — la file continue. */
  onCancelCurrent: (() => void) | null = null;
  /** Tap sur le cercle de l'action en cours : le jeu dit ce qui se fait. */
  onCurrentTap: (() => void) | null = null;
  /** Tap sur la pastille (le glyphe) : notification d'info — le retrait
   *  = la croix de la pastille (retour7c). */
  onQueuedTap: ((libelle: string) => void) | null = null;
  /** Tap sur la ligne « Autonomie » : cycle basse → moyenne → haute. */
  onAutonomyTap: (() => void) | null = null;
  /** Libellé courant (toast au tap sur le cercle). */
  currentActionText = '';
  /** Tap sur une pastille de file : retire cette seule action. */
  onRemoveQueued: ((objectId: string, actionId: string) => void) | null = null;
  /** Tap sur la ✕ d'un « Aller ici » : retire CE déplacement (x/z). */
  onRemoveQueuedMove: ((x: number, z: number) => void) | null = null;
  /** Retire UNE discussion en file (✕ de sa pastille). */
  onRemoveQueuedSocial: ((actionId: string, targetId: string) => void) | null = null;
  /** Portrait tapé : basculer le foyer sur l'autre Sim. */
  onSwitchSim: ((simId: string) => void) | null = null;
  /** Tap sur la pastille de conversation : dire avec qui/quoi (R1). */
  onSocialTap: ((libelle: string, autreId: string, enAttente: number) => void) | null = null;
  /** Appelé à chaque fermeture de la feuille d'actions (fermeture, tap, action lancée). */
  onSheetClose: (() => void) | null = null;
  /** Recentrage caméra sur le Sim (bouton cible). */
  onCenterSim: (() => void) | null = null;

  /** Dernier état vu — pour re-rendre au tap sur la pastille (et4d). */
  private lastState: GameState | null = null;

  // Cache des valeurs affichées (DOM write seulement si changement)
  private lastDay = -1;
  private lastTime = '';
  private lastSpeed = -1;
  private lastEmotion = '';
  private lastInitial = '';
  private lastActionKey = '';
  private lastGrabState = '';
  private readonly lastNeeds = new Map<NeedKey, string>();

  constructor(root: HTMLElement) {
    root.innerHTML = '';
    this.root = root;

    const top = el('div', 'hud-top');
    const clock = document.createElement('button');
    clock.type = 'button';
    clock.className = 'clock-card card';
    clock.setAttribute('aria-label', 'Vitesse du jeu — toucher pour changer');
    this.clockIcon = el('span', 'clock-icon');
    this.clockIcon.innerHTML = SUN_SVG;
    const clockText = el('div', 'clock-text');
    this.dayEl = el('span', 'clock-day', 'Jour 1');
    this.timeEl = el('span', 'clock-time', '08:00');
    clockText.append(this.dayEl, this.timeEl);
    this.speedPillEl = el('span', 'speed-pill', SPEED_LABELS[1]);
    clock.append(this.clockIcon, clockText, this.speedPillEl);
    // Horloge = un SEUL bouton : tap = cycle des vitesses (setSpeed).
    clock.addEventListener('click', () => {
      const cur = this.lastSpeed < 0 ? 1 : this.lastSpeed;
      this.onSpeedChange?.(((cur + 1) % 4) as 0 | 1 | 2 | 3);
    });

    // Cible de recentrage : sous l'horloge, coin haut droit (40 px).
    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'cam-focus';
    focusBtn.setAttribute('aria-label', 'Centrer la caméra sur le Sim');
    focusBtn.innerHTML = FOCUS_SVG;
    focusBtn.addEventListener('click', () => this.onCenterSim?.());
    const right = el('div', 'hud-right');
    right.append(clock, focusBtn);

    const bottom = el('div', 'hud-bottom');
    const simCard = el('div', 'card sim-card');
    // Poignée : se déroule les besoins au tap — et prend la couleur du
    // besoin le plus bas (alerte type Sims 4, fiche repliée).
    this.grabEl = el('div', 'sim-grab');
    this.grabEl.addEventListener('click', () => simCard.classList.toggle('expanded'));
    const header = el('div', 'sim-header');
    // Visage = SEUL indicateur visuel d'humeur (4a) : 40 px replié,
    // 52 px déplié ; tap = fiche profil (4d), sans déplier la carte.
    this.faceBtn = document.createElement('button');
    this.faceBtn.type = 'button';
    this.faceBtn.className = 'sim-face-btn';
    this.faceBtn.setAttribute('aria-label', 'Changer de Sim');
    this.faceEl = el('span', 'sim-face');
    this.faceCount = el('span', 'sim-count', '');
    this.faceBtn.append(this.faceEl, this.faceCount);
    this.faceBtn.addEventListener('click', () => {
      const st = this.lastState;
      if (!st || st.sims.length < 2) return;
      const i = st.sims.findIndex((s) => s.id === st.focus);
      const next = st.sims[(i + 1) % st.sims.length]!;
      this.onSwitchSim?.(next.id);
    });
    const titleBlock = el('div', 'sim-title');
    this.nameEl = el('span', 'sim-name', 'Sim');
    const moodLine = el('div', 'mood-line');
    this.emotionEl = el('span', 'mood-word', 'Bien');
    moodLine.append(this.emotionEl);
    titleBlock.append(this.nameEl, moodLine);
    // Traits toujours visibles à DROITE, tronqués si longs (retour :
    // ni popup centrée, ni « caractères » à gérer — le CSS gère l'excès).
    this.traitsEl = el('div', 'sim-traits');
    header.append(this.faceBtn, titleBlock, this.traitsEl);
    // Fiche repliée par défaut : tap sur header OU poignée = dérouler (4c).
    header.addEventListener('click', () => simCard.classList.toggle('expanded'));

    // Besoins en anneaux (4c) : repliés via grid-template-rows 0fr.
    const needsWrap = el('div', 'needs-wrap');
    const needs = el('div', 'needs');
    for (const key of NEED_KEYS) {
      const row = el('div', 'need-row');
      row.dataset.state = 'vert';
      row.setAttribute('role', 'button');
      const ring = el('div', 'need-ring');
      ring.innerHTML = NEED_RING_SVG;
      const valueCircle = ring.querySelector<SVGElement>('.need-fill');
      if (valueCircle) this.needFills.set(key, valueCircle);
      const glyph = el('span', 'need-glyph');
      glyph.innerHTML = GLYPHS[NEED_ICON[key]] ?? '';
      const label = el('span', 'need-label', NEED_LABELS[key]);
      // Bulle de valeur au tap : « Faim · 30 % » pendant2 s.
      const bubble = el('span', 'need-bubble');
      bubble.hidden = true;
      let hideTimer = 0;
      row.addEventListener('click', () => {
        const st0 = this.lastState;
        const vu = st0 ? (st0.sims.find((s) => s.id === st0.focus) ?? st0.sims[0]) : undefined;
        const v = vu?.besoins[key] ?? 0;
        bubble.textContent = `${NEED_LABELS[key]} · ${Math.round(v)} %`;
        bubble.hidden = false;
        window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(() => {
          bubble.hidden = true;
        }, 2000);
      });
      ring.append(glyph, bubble);
      row.append(ring, label);
      needs.append(row);
      this.needRows.set(key, row);
    }
    needsWrap.append(needs);

    // Pastille d'actions en haut à GAUCHE (même carte/hauteur que
    // l'horloge) : repliée = action en cours ; tap = dépliée (file +
    // autonomie). La barre du bas disparaît (refonte étape 3).
    const actionPill = el('div', 'action-pill card');
    this.actionPillEl = actionPill;
    this.actionLine = el('div', 'action-strip');
    this.actionLine.hidden = true;
    // Ligne « Autonomie » : bas de la pastille dépliée, tap = cycle.
    this.autoRow = document.createElement('button');
    this.autoRow.type = 'button';
    this.autoRow.className = 'auto-row';
    this.autoRow.addEventListener('click', () => this.onAutonomyTap?.());
    actionPill.append(this.actionLine, this.autoRow);
    // Tap sur le vide de la pastille = déplier/replier ; les boutons
    // internes (cercle, ✕) gèrent leur propre tap.
    actionPill.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('button')) return;
      actionPill.classList.toggle('expanded');
      if (this.lastState) this.renderActionLine(this.lastState);
    });
    // Indice replié (4b) : besoin le plus bas + « bientôt » / « urgent ».
    this.hintEl = el('div', 'sim-hint', 'Tout va bien');
    simCard.append(this.grabEl, header, this.hintEl, needsWrap);
    bottom.append(simCard);
    top.append(actionPill, right);

    // Feuille d'actions d'objet (tap sur meuble)
    this.objectSheet = el('div', 'object-sheet');
    this.objectSheet.hidden = true;
    const sheetHead = el('div', 'object-sheet-head');
    this.objectSheetName = el('span', 'object-name', '');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sheet-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideObjectSheet());
    sheetHead.append(this.objectSheetName, close);
    this.objectSheetList = el('div', 'object-actions');
    this.objectSheet.append(sheetHead, this.objectSheetList);

    root.append(top, bottom, this.objectSheet);
  }

  /** Met à jour le HUD — n'écrit dans le DOM que ce qui a réellement changé. */
  update(state: GameState): void {
    this.lastState = state;
    // Bascule de Sim focalisé : toutes les signatures du bloc Sim repartent.
    if (state.focus !== this.lastFocus) {
      this.lastFocus = state.focus;
      this.lastActionKey = '';
      this.lastInitial = '';
      this.lastEmotion = '';
      this.lastNeeds.clear();
      this.lastGrabState = '';
      this.traitsEl.textContent = '';
    }
    const sim = state.sims.find((s) => s.id === state.focus) ?? state.sims[0];

    if (state.clock.day !== this.lastDay) {
      this.lastDay = state.clock.day;
      this.dayEl.textContent = `Jour ${state.clock.day}`;
    }
    const time = formatTime(state.clock.minuteOfDay);
    if (time !== this.lastTime) {
      this.lastTime = time;
      this.timeEl.textContent = time;
      const isDay = state.clock.minuteOfDay >= 6 * 60 && state.clock.minuteOfDay < 19 * 60;
      this.clockIcon.innerHTML = isDay ? SUN_SVG : MOON_SVG;
      this.clockIcon.classList.toggle('night', !isDay);
    }
    if (state.speed !== this.lastSpeed) {
      this.lastSpeed = state.speed;
      this.speedPillEl.textContent = SPEED_LABELS[state.speed] ?? 'Pause';
    }
    if (!sim) return;

    const initial = sim.nom.charAt(0).toUpperCase();
    if (initial !== this.lastInitial) {
      this.lastInitial = initial;
      this.nameEl.textContent = sim.nom;
    }
    if (sim.emotion !== this.lastEmotion) {
      this.lastEmotion = sim.emotion;
      const color = EMOTION_COLORS[sim.emotion];
      this.emotionEl.textContent = EMOTION_LABELS[sim.emotion];
      this.emotionEl.style.color = color;
      // Visage = émotion seule ; bordure transitionne en0,2 s (4a).
      this.faceEl.innerHTML = faceSvg(sim.emotion);
      this.faceEl.style.setProperty('--face-color', color);
    }
    const idx = state.sims.findIndex((s) => s.id === sim.id);
    this.faceCount.textContent = state.sims.length > 1 ? `${idx + 1}/${state.sims.length}` : '';
    this.faceBtn.setAttribute('aria-label', `Changer de Sim (actuellement ${sim.nom})`);
    if (this.traitsEl.textContent === '') {
      // Garantie de place :3 traits maximum + « +N » (jamais de mesure,
      // jamais de débordement —12 traits = « a, b, c +9 » ; le titre
      // (info-bulle desktop) porte la liste complète).
      const t = sim.traits;
      this.traitsEl.textContent =
        t.length > 3
          ? `${t.slice(0, 3).map(traitLabel).join(', ')} +${t.length - 3}`
          : t.map(traitLabel).join(', ');
      this.traitsEl.title = t.map(traitLabel).join(', ');
    }
    const autoTexte = `Autonomie · ${AUTONOMY_LABELS[state.autonomyLevel]}`;
    if (this.autoRow.textContent !== autoTexte) this.autoRow.textContent = autoTexte;
    let worst = 100;
    let worstKey: NeedKey = 'faim';
    for (const key of NEED_KEYS) {
      const v = sim.besoins[key];
      if (v < worst) {
        worst = v;
        worstKey = key;
      }
      const st = needState(v);
      // Signature valeur+état : l'anneau ET la couleur ne bougent que si
      // la signature change (remplissage = stroke-dasharray,4c).
      const sig = `${Math.round(v)}|${st}`;
      if (this.lastNeeds.get(key) !== sig) {
        this.lastNeeds.set(key, sig);
        const fill = this.needFills.get(key)!;
        const row = this.needRows.get(key)!;
        fill.style.strokeDasharray = `${((v / 100) * NEED_RING_C).toFixed(1)} ${NEED_RING_C}`;
        if (row.dataset.state !== st) row.dataset.state = st;
        row.setAttribute('aria-label', `${NEED_LABELS[key]} · ${Math.round(v)} %`);
      }
    }
    // Indice replié (4b) — sa signature vit dans lastNeeds (clé dédiée).
    const hintState = needState(worst);
    const hint =
      worst < 15
        ? `${NEED_LABELS[worstKey]} · urgent`
        : worst < 35
          ? `${NEED_LABELS[worstKey]} · bientôt`
          : 'Tout va bien';
    const hintSig = `${hint}|${hintState}`;
    if (this.lastNeeds.get(HINT_SIG as NeedKey) !== hintSig) {
      this.lastNeeds.set(HINT_SIG as NeedKey, hintSig);
      this.hintEl.textContent = hint;
      this.hintEl.dataset.state = hintState;
    }
    // Poignée = alerte besoin (indicateur TS4-style fiche repliée).
    const grabState = needState(worst);
    if (grabState !== this.lastGrabState) {
      this.lastGrabState = grabState;
      this.grabEl.dataset.state = grabState;
    }

    this.renderActionLine(state);
  }

  // ------------------------------------------------------- ligne d'action

  private renderActionLine(state: GameState): void {
    const sim = state.sims.find((s) => s.id === state.focus) ?? state.sims[0];
    if (!sim) {
      this.actionLine.hidden = true;
      return;
    }
    this.actionLine.hidden = false;

    const expanded = this.actionPillEl.classList.contains('expanded');
    let key: string;
    let text: string;
    let progress: number | null = null;

    if (sim.current) {
      const placed = findPlaced(state.objects, sim.current.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      const action = type?.actions.find((a) => a.id === sim.current!.actionId);
      key = `cur:${sim.current.objectId}:${sim.current.actionId}`;
      text = `${type?.label ?? 'Action'} — ${action?.label ?? sim.current.actionId}`;
      progress = 1 - sim.current.remaining / sim.current.total;
    } else if (sim.pending) {
      const placed = findPlaced(state.objects, sim.pending.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      key = `pen:${sim.pending.objectId}:${sim.pending.actionId}`;
      text = `${type?.label ?? 'Action'} — en route…`;
    } else if (sim.path.length > 0) {
      key = 'walk';
      text = 'Déplacement…';
    } else {
      // Rien en cours : clé de signature seule — la pastille reste VIDE
      // (retour : aucun libellé d'inactivité).
      key = 'idle';
      text = '';
    }

    const queueKey = sim.queue
      .map((q) =>
        'move' in q
          ? `mv:${q.move.x}:${q.move.z}`
          : 'social' in q
            ? `so:${q.social.actionId}:${q.social.targetId}`
            : `${q.objectId}:${q.actionId}`,
      )
      .join('|');
    // Signature = état de pliage + action + file + niveau d'autonomie
    // (l'autonomie s'affiche dans la pastille dépliée).
    // La conversation fait partie de la signature ; ses discussions en file
    // sont dans queueKey (v50 : tout est dans la file commune).
    const soc = sim.social ? `${sim.social.actionId}:${sim.social.autreId}` : '';
    const fullKey = `${expanded ? 'x' : 'c'}|${key}|${queueKey}|soc:${soc}|a${state.autonomyLevel}`;
    if (fullKey !== this.lastActionKey) {
      this.lastActionKey = fullKey;
      this.actionLine.innerHTML = '';
      const ref = sim.current ?? sim.pending;
      const walking = !ref && sim.path.length > 0;
      if (ref || walking) {
        const unit = el('div', 'current-unit');
        const circle = document.createElement('button');
        circle.type = 'button';
        circle.className = 'current-circle';
        circle.innerHTML = RING_SVG;
        if (walking) {
          const g = el('span', 'action-glyph');
          g.innerHTML = GLYPHS.deplacement ?? '';
          circle.append(g);
        } else if (ref) {
          const placed = findPlaced(state.objects, ref.objectId);
          const type = placed ? findObjectType(placed.typeId) : null;
          const action = type?.actions.find((a) => a.id === ref.actionId);
          const glyph = action?.icon ? GLYPHS[action.icon] : undefined;
          if (glyph) {
            const g = el('span', 'action-glyph');
            g.innerHTML = glyph;
            circle.append(g);
          }
        }
        circle.title = text;
        circle.addEventListener('click', () => this.onCurrentTap?.());
        unit.append(circle);
        // ✕ TOUJOURS visible (retour utilisateur : annuler l'en cours
        // même replié).
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'current-cancel';
        cancel.setAttribute('aria-label', 'Annuler l’action');
        cancel.textContent = '✕';
        cancel.addEventListener('click', () => this.onCancelCurrent?.());
        unit.append(cancel);
        this.actionLine.append(unit);
        this.currentActionText = text;
      } else {
        // Rien en cours : VIDE (retour — pas de libellé d'inactivité).
        this.currentActionText = '';
      }
      // Conversation (R1) : elle doit SE VOIR dans la barre d'actions —
      // seule (aucune action) ou en parallèle (multitâche « parler en
      // mangeant »). Glyph seul en replié quand l'action occupe déjà la
      // place ; libellé complet dès qu'il y a de la place (ou déplié).
      if (sim.social) {
        const act = SOCIAL_ACTIONS.find((a) => a.id === sim.social!.actionId);
        const autre = state.sims.find((s) => s.id === sim.social!.autreId);
        const libelle = `${act?.label ?? 'Discuter'}${autre ? ` · ${autre.nom}` : ''}`;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'social-chip';
        chip.title = libelle;
        chip.setAttribute('aria-label', `En conversation : ${libelle}`);
        const ic = el('span', 'social-glyph');
        ic.innerHTML = GLYPHS[act?.icon ?? 'chat'] ?? '';
        chip.append(ic);
        if (expanded || (!ref && !walking)) {
          chip.append(el('span', 'social-text', libelle));
        }
        // Discussions en attente : « +N » — comptées dans la file commune.
        const enAttente = sim.queue.filter((q) => 'social' in q).length;
        chip.addEventListener('click', () =>
          this.onSocialTap?.(libelle, sim.social!.autreId, enAttente),
        );
        if (enAttente > 0) {
          chip.append(el('span', 'q-more', `+${enAttente}`));
        }
        this.actionLine.append(chip);
      }
      if (sim.queue.length > 0) {
        // File TOUJOURS visible : en ligne repliée (max2 + « +N », sinon
        // la barre déborde), en colonne dépliée avec tout. Chaque pastille
        // porte SA croix — tap glyphe = info, tap ✕ = retirer (retour7c).
        const list = el('div', 'queue-list');
        // Dépliée : « N en file » en tête — on voit l'étendue totale,
        // on fait défiler, on supprime chaque pastille par sa ✕.
        if (expanded) {
          list.append(el('div', 'queue-count', `${sim.queue.length} en file`));
        }
        const limite = expanded ? sim.queue.length : 2;
        for (const q of sim.queue.slice(0, limite)) {
          if ('move' in q) {
            const item = el('div', 'q-item');
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'q-dot';
            dot.innerHTML = GLYPHS.deplacement ?? '';
            dot.title = 'Aller ici';
            dot.setAttribute('aria-label', 'Voir le déplacement');
            dot.addEventListener('click', () => this.onQueuedTap?.('Aller ici'));
            const croix = document.createElement('button');
            croix.type = 'button';
            croix.className = 'q-item-x';
            croix.textContent = '✕';
            croix.setAttribute('aria-label', 'Retirer le déplacement');
            croix.addEventListener('click', () => this.onRemoveQueuedMove?.(q.move.x, q.move.z));
            item.append(dot, croix);
            list.append(item);
            continue;
          }
          if ('social' in q) {
            const action = SOCIAL_ACTIONS.find((a) => a.id === q.social.actionId);
            const cible = state.sims.find((s) => s.id === q.social.targetId);
            const libelle = `${action?.label ?? 'Discuter'}${cible ? ` · ${cible.nom}` : ''}`;
            const item = el('div', 'q-item');
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'q-dot';
            dot.innerHTML = GLYPHS[action?.icon ?? 'chat'] ?? '';
            dot.title = libelle;
            dot.setAttribute('aria-label', `Voir : ${libelle}`);
            dot.addEventListener('click', () => this.onQueuedTap?.(libelle));
            const croix = document.createElement('button');
            croix.type = 'button';
            croix.className = 'q-item-x';
            croix.textContent = '✕';
            croix.setAttribute('aria-label', `Retirer : ${libelle}`);
            croix.addEventListener('click', () =>
              this.onRemoveQueuedSocial?.(q.social.actionId, q.social.targetId),
            );
            item.append(dot, croix);
            list.append(item);
            continue;
          }
          const placed = findPlaced(state.objects, q.objectId);
          const type = placed ? findObjectType(placed.typeId) : null;
          const action = type?.actions.find((a) => a.id === q.actionId);
          const glyph = action?.icon ? GLYPHS[action.icon] : undefined;
          if (!action || !glyph) continue;
          const libelle = `${type?.label ?? ''} — ${action.label}`;
          const item = el('div', 'q-item');
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'q-dot';
          dot.innerHTML = glyph;
          dot.title = libelle;
          dot.setAttribute('aria-label', `Voir : ${action.label}`);
          dot.addEventListener('click', () => this.onQueuedTap?.(libelle));
          const croix = document.createElement('button');
          croix.type = 'button';
          croix.className = 'q-item-x';
          croix.textContent = '✕';
          croix.setAttribute('aria-label', `Retirer : ${action.label}`);
          croix.addEventListener('click', () => this.onRemoveQueued?.(q.objectId, q.actionId));
          item.append(dot, croix);
          list.append(item);
        }
        this.actionLine.append(list);
        // Repliée et file longue : « +N » (span → tap = déplier la pastille).
        if (!expanded && sim.queue.length > limite) {
          this.actionLine.append(el('span', 'q-more', `+${sim.queue.length - limite}`));
        }
      }
    }
    if (progress !== null) {
      const ringFill = this.actionLine.querySelector<HTMLElement>('.ring-fill');
      if (ringFill) ringFill.style.strokeDashoffset = String(RING_C * (1 - progress));
    }
  }

  // ------------------------------------------------------- carte sociale (R1)

  /** Petite carte ancrée au Sim : visage, barres lisibles, onglets par
   *  famille,3 actions max — la scène reste visible autour. */
  showSocialCard(opts: SocialCardOpts): void {
    if (this.socialOpts?.target.id !== opts.target.id) this.socialTab = 'amical';
    this.socialOpts = opts;
    const host = this.objectSheet.parentElement ?? document.body;
    if (!this.socialBackdrop) {
      this.socialBackdrop = el('div', 'social-backdrop');
      this.socialBackdrop.addEventListener('click', () => this.hideSocialCard());
      host.append(this.socialBackdrop);
    }
    if (!this.socialCard) {
      this.socialCard = el('div', 'social-card');
      host.append(this.socialCard);
    }
    this.renderSocialCard();
  }

  hideSocialCard(): void {
    this.socialOpts = null;
    this.socialCard?.remove();
    this.socialBackdrop?.remove();
    this.socialCard = null;
    this.socialBackdrop = null;
  }

  private renderSocialCard(): void {
    const o = this.socialOpts;
    const card = this.socialCard;
    if (!o || !card) return;
    card.innerHTML = '';
    // Tête : visage de l'autre Sim (il réagit — émotion du moment) + palier.
    const head = el('div', 'sc-head');
    const face = el('span', 'sc-face');
    face.innerHTML = faceSvg(o.target.emotion);
    face.style.setProperty('--face-color', EMOTION_COLORS[o.target.emotion]);
    const idb = el('div', 'sc-id');
    idb.append(el('span', 'sc-nom', o.target.nom), el('span', 'sc-palier', o.palier));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sc-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideSocialCard());
    head.append(face, idb, close);
    card.append(head);
    // Barres : zéro AU CENTRE — à0 la barre est vide (retour : plus de
    // « à moitié pleine »). Le +/− du dernier geste clignote à droite.
    const bars = el('div', 'rel-bars');
    const axes = [
      { label: 'Amitié', valeur: o.rel.amitie, axe: 'amitie' as const },
      { label: 'Romance', valeur: o.rel.romance, axe: 'romance' as const },
    ];
    for (const j of axes) {
      const row = el('div', 'rel-bar');
      row.append(el('span', 'rel-label', j.label));
      const track = el('div', 'rel-track');
      const fill = el('div', 'rel-fill');
      const pct = Math.abs(j.valeur) / 2;
      fill.style.left = j.valeur >= 0 ? '50%' : `${50 - pct}%`;
      fill.style.width = `${pct}%`;
      fill.dataset.axe = j.axe;
      track.append(fill);
      row.append(track);
      row.append(el('span', 'rel-val', j.valeur > 0 ? `+${j.valeur}` : String(j.valeur)));
      const d = o.delta ? o.delta[j.axe] : 0;
      if (d) {
        const chip = el('span', 'rel-delta', d > 0 ? `+${d}` : String(d));
        row.append(chip);
        window.setTimeout(() => chip.remove(), 1600);
      }
      bars.append(row);
    }
    card.append(bars);
    // Onglets : une icône par famille (TS4 : amical / drôle / romantique /
    // méchant) — pas de phrase de règles, on découvre en jouant.
    const tabs = el('div', 'sc-tabs');
    for (const c of CATEGORIES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = c.id === this.socialTab ? 'sc-tab on' : 'sc-tab';
      b.innerHTML = GLYPHS[c.icon] ?? '';
      b.title = c.label;
      b.setAttribute('aria-label', c.label);
      b.addEventListener('click', () => {
        this.socialTab = c.id;
        this.renderSocialCard();
      });
      tabs.append(b);
    }
    card.append(tabs);
    // Actions de l'onglet : cadenas SANS texte si verrouillé (le palier
    // reste dans l'info-bulle desktop uniquement).
    const list = el('div', 'sc-actions');
    const actions = SOCIAL_ACTIONS.filter((a) => a.categorie === this.socialTab);
    for (const a of actions) {
      const requis = actionDebloquee(a.id, o.rel);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = requis ? 'sc-action locked' : 'sc-action';
      const g = el('span', 'sc-ic');
      g.innerHTML = GLYPHS[requis ? 'cadenas' : a.icon] ?? '';
      b.append(g, el('span', '', a.label));
      if (requis) {
        b.disabled = true;
        b.title = `Se débloque au palier « ${requis} »`;
      } else {
        b.addEventListener('click', () => o.onPick(a.id));
      }
      list.append(b);
    }
    card.append(list);
    // Ancrage : au-dessus de la tête ; SOUS le Sim si ça mordrait sur la
    // barre haute (pastille/horloge) ; bords respectés.
    card.style.left = `${o.anchor.x}px`;
    card.style.top = `${o.anchor.y}px`;
    card.classList.remove('below');
    let r = card.getBoundingClientRect();
    if (r.top < 116) {
      card.classList.add('below');
      r = card.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 8) card.classList.remove('below');
    }
    if (r.left < 8) card.style.left = '16px';
    if (r.right > window.innerWidth - 8) card.style.left = `${window.innerWidth - 16}px`;
  }

  // ------------------------------------------------------- feuille objet

  showObjectSheet(name: string, actions: ActionChoice[], onPick: (actionId: string) => void): void {
    this.objectSheetName.textContent = name;
    this.objectSheetList.innerHTML = '';
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'object-action';
      const dur = action.durationMin > 0 ? `${action.durationMin} min` : 'immédiat';
      const left = el('span', 'oa-left', '');
      const glyph = action.icon ? GLYPHS[action.icon] : undefined;
      if (glyph) {
        const g = el('span', 'oa-icon');
        g.innerHTML = glyph;
        left.append(g);
      }
      left.append(el('span', 'oa-label', action.label));
      const time = el('span', 'oa-dur', dur);
      btn.append(left, time);
      btn.addEventListener('click', () => onPick(action.id));
      this.objectSheetList.append(btn);
    }
    this.objectSheet.hidden = false;
  }

  hideObjectSheet(): void {
    if (!this.objectSheet.hidden) this.onSheetClose?.();
    this.objectSheet.hidden = true;
  }

}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
