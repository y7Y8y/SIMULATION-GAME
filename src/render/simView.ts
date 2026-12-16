import * as THREE from 'three';
import type { SimState } from '../sim/state';
import type { Emotion } from '../sim/mood';
import { OBJECT_TYPES, type PlacedObject } from '../sim/objects';
import { worstNeed, type NeedKey } from '../sim/needs';
import { GLYPHS, NEED_ICON } from '../ui/glyphs';
import { SOCIAL_ACTIONS } from '../sim/relations';
import { PLUMBOB_COLORS } from '../ui/emotionStyle';
import { PALETTE } from './palette';

/** Avatar articulé stylisé (tête grosse, proportions chaleureuses).
 *  Animation : marche (jambes/bras/oscillation) — à l'arrêt, pose neutre
 *  (l'idle continu serait un coût batterie inutile, docs/02 §3).
 *  En M3 : remplacement par un modèle glTF skeletté (docs/05 D5). */

export class SimView {
  readonly group = new THREE.Group();
  /** Id du Sim que cette vue dessine (appariement avec l'état). */
  readonly simId: string;
  private readonly rig: THREE.Group;
  private readonly legL: THREE.Group;
  private readonly legR: THREE.Group;
  private readonly armL: THREE.Group;
  private readonly armR: THREE.Group;
  private readonly ring: THREE.Mesh;
  private readonly plumbob: THREE.Mesh;
  private readonly plumbobMat: THREE.MeshStandardMaterial;
  private phase = 0;
  private facing = 0;
  private lastEmotion = '';
  /**0 = debout,1 = assis (action « asseoir »), easing entre les deux. */
  private sitT = 0;
  /**0 = debout,1 = couché (actions « dormir »/« sieste »), easing. */
  private lieT = 0;
  /** Hauteur de marche (dalle FLOOR_H vs jardin) — easing pour enjamber le seuil. */
  private groundY = 0;
  private groundYTarget = 0;
  /** Objets placés : pour ancrer les poses SUR le meuble (assise, matelas). */
  private readonly objects: readonly PlacedObject[];
  /** Dernier objet de pose — l'ancrage tient pendant l'easing de retour. */
  private poseObjId: string | null = null;
  /** Vie au repos (retour7d) : respiration + regards — compteur10 Hz. */
  private idleAcc = 0;
  private lookT = 0;
  private lookTarget = 0;
  /** Bulle de pensée : icône du besoin critique, jamais de texte. */
  private bubble: THREE.Sprite | null = null;
  private bubbleKey = '';
  private readonly bubbleTextures = new Map<string, THREE.CanvasTexture>();

  constructor(scene: THREE.Scene, sim: SimState, objects: readonly PlacedObject[] = []) {
    this.objects = objects;
    // Tap sur le Sim = recentrage caméra (GameApp lit ce marqueur).
    this.group.userData.isSim = true;
    this.group.userData.simId = sim.id;
    this.simId = sim.id;
    // Tenue : chaque membre du foyer porte une couleur de t-shirt qui lui
    // est propre (les deux Sims se distinguent d'un coup d'œil).
    const AUTRE_SHIRT = [0xc77dff, 0xff9f43, 0x2ec4b6, 0xef476f];
    const hash = [...sim.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const shirtColor = sim.id === 'sim-1' ? PALETTE.shirt : AUTRE_SHIRT[hash % AUTRE_SHIRT.length]!;
    const skin = new THREE.MeshStandardMaterial({ color: PALETTE.skin, roughness: 0.85 });
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 });
    const pants = new THREE.MeshStandardMaterial({ color: PALETTE.pants, roughness: 0.9 });
    const shoes = new THREE.MeshStandardMaterial({ color: PALETTE.shoes, roughness: 0.9 });
    const hair = new THREE.MeshStandardMaterial({ color: PALETTE.hair, roughness: 1 });
    const eye = new THREE.MeshStandardMaterial({ color: PALETTE.eye, roughness: 0.5 });

    this.rig = new THREE.Group();
    this.group.add(this.rig);

    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // Torse
    mesh(new THREE.BoxGeometry(0.5, 0.58, 0.3), shirt, 0, 1.11, 0, this.rig);

    // Tête + cheveux + visage
    const head = mesh(new THREE.SphereGeometry(0.27, 14, 12), skin, 0, 1.66, 0, this.rig);
    head.scale.set(1, 1.04, 0.97);
    const hairCap = mesh(
      new THREE.SphereGeometry(0.282, 14, 10, 0, Math.PI * 2, 0, 1.75),
      hair,
      0,
      1.67,
      0,
      this.rig,
    );
    hairCap.scale.set(1, 1.02, 1);
    mesh(new THREE.SphereGeometry(0.04, 8, 6), eye, -0.095, 1.68, 0.235, this.rig);
    mesh(new THREE.SphereGeometry(0.04, 8, 6), eye, 0.095, 1.68, 0.235, this.rig);
    const smile = mesh(
      new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI),
      eye,
      0,
      1.585,
      0.245,
      this.rig,
    );
    smile.rotation.z = Math.PI;
    smile.castShadow = false;

    // Bras (pivot épaule)
    const makeArm = (side: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(0.31 * side, 1.36, 0);
      this.rig.add(pivot);
      mesh(new THREE.BoxGeometry(0.14, 0.46, 0.16), shirt, 0, -0.23, 0, pivot);
      mesh(new THREE.SphereGeometry(0.075, 8, 6), skin, 0, -0.5, 0, pivot);
      return pivot;
    };
    this.armL = makeArm(-1);
    this.armR = makeArm(1);

    // Jambes (pivot hanche)
    const makeLeg = (side: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(0.13 * side, 0.82, 0);
      this.rig.add(pivot);
      mesh(new THREE.BoxGeometry(0.17, 0.64, 0.19), pants, 0, -0.32, 0, pivot);
      mesh(new THREE.BoxGeometry(0.18, 0.11, 0.27), shoes, 0, -0.66, 0.03, pivot);
      return pivot;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // Anneau de sélection (accent UI) — diamètre contenu : il ne doit jamais
    // dépasser la distance de libre-service des murs (0,4) sinon il « entre
    // dans le mur » à chaque passage.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.4, 26),
      new THREE.MeshBasicMaterial({
        color: PALETTE.accent,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.03;
    this.group.add(this.ring);

    // Plumbob : losange suspendu au-dessus de la tête, couleur = émotion
    this.plumbobMat = new THREE.MeshStandardMaterial({
      color: PLUMBOB_COLORS[sim.emotion] ?? 0x5ad66a,
      emissive: 0x1e7a3a,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.1,
    });
    this.plumbob = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), this.plumbobMat);
    this.plumbob.scale.set(0.72, 1.5, 0.72);
    this.plumbob.position.y = 2.24;
    this.plumbob.castShadow = false;
    this.group.add(this.plumbob);

    this.group.position.set(sim.x, 0, sim.z);
    scene.add(this.group);
  }

  /** Suit l'état : position exacte (le pas de simulation est fractionnaire),
   *  orientation douce, animation de marche. Retourne « scène à redessiner ». */
  sync(sim: SimState, dtSeconds: number): boolean {
    let changed = false;

    // Couleur du plumbob = émotion dominante (mise à jour uniquement si changement)
    if (sim.emotion !== this.lastEmotion) {
      this.lastEmotion = sim.emotion;
      const color = PLUMBOB_COLORS[sim.emotion] ?? 0x5ad66a;
      this.plumbobMat.color.setHex(color);
      this.plumbobMat.emissive.setHex(color).multiplyScalar(0.45);
      changed = true;
    }

    const dx = sim.x - this.group.position.x;
    const dz = sim.z - this.group.position.z;
    const moved = Math.abs(dx) > 1e-4 || Math.abs(dz) > 1e-4;
    if (moved) {
      this.group.position.x = sim.x;
      this.group.position.z = sim.z;
      changed = true;
    }

    // Poses d'action : assis (banc/canapé/toilettes) ou couché (lit)
    const actionId = sim.current?.actionId;
    const wantSit = actionId === 'asseoir' || actionId === 'toilettes' ? 1 : 0;
    const wantLie = actionId === 'dormir' || actionId === 'sieste' ? 1 : 0;

    // En pause, la position n'avance pas → pas de marche sur place.
    if (moved && sim.targetX !== null && sim.targetZ !== null) {
      const desired = Math.atan2(sim.targetX - sim.x, sim.targetZ - sim.z);
      let delta = desired - this.facing;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.facing += delta * Math.min(1, dtSeconds * 12);
      this.group.rotation.y = this.facing;

      // Marche : oscillations jambe/bras + léger rebond
      this.phase += dtSeconds * 9;
      const s = Math.sin(this.phase);
      this.legL.rotation.x = s * 0.72;
      this.legR.rotation.x = -s * 0.72;
      this.armL.rotation.x = -s * 0.55;
      this.armR.rotation.x = s * 0.55;
      this.rig.position.y = Math.abs(Math.sin(this.phase * 2)) * 0.045;
      this.rig.rotation.z = s * 0.02;
      changed = true;
    } else if (
      wantSit === 0 &&
      wantLie === 0 &&
      (this.legL.rotation.x !== 0 ||
        this.armL.rotation.x !== 0 ||
        this.rig.position.y !== 0 ||
        this.rig.rotation.x !== 0)
    ) {
      // Retour à la pose neutre (amorti)
      const k = Math.min(1, dtSeconds * 10);
      this.legL.rotation.x += (0 - this.legL.rotation.x) * k;
      this.legR.rotation.x += (0 - this.legR.rotation.x) * k;
      this.armL.rotation.x += (0 - this.armL.rotation.x) * k;
      this.armR.rotation.x += (0 - this.armR.rotation.x) * k;
      this.rig.position.y += (0 - this.rig.position.y) * k;
      this.rig.rotation.z += (0 - this.rig.rotation.z) * k;
      this.rig.rotation.x += (0 - this.rig.rotation.x) * k;
      changed = true;
    }

    // Application de la pose assise (après les autres blocs : elle gagne)
    if (wantSit === 1 || this.sitT > 0.001) {
      const prev = this.sitT;
      this.sitT = prev + (wantSit - prev) * Math.min(1, dtSeconds * 6);
      if (wantSit === 0 && this.sitT < 0.002) this.sitT = 0;
      const e = this.sitT;
      this.legL.rotation.x = -1.35 * e;
      this.legR.rotation.x = -1.35 * e;
      this.armL.rotation.x = -0.45 * e;
      this.armR.rotation.x = -0.45 * e;
      // Hanches à hauteur d'assise (0,5), pieds au sol : −0,40 sous la hanche
      // debout (0,85) — marche sur herbe comme sur le perron.
      this.rig.position.y = -0.4 * e;
      this.rig.rotation.x = 0.1 * e;
      if (Math.abs(this.sitT - prev) > 1e-4) changed = true;
    }

    // Pose couchée (dormir/sieste) : corps allongé, surélevé à la hauteur
    // du matelas, la tête vers le haut du lit (le Sim arrive au pied).
    if (wantLie === 1 || this.lieT > 0.001) {
      const prev = this.lieT;
      this.lieT = prev + (wantLie - prev) * Math.min(1, dtSeconds * 6);
      if (wantLie === 0 && this.lieT < 0.002) this.lieT = 0;
      const e = this.lieT;
      this.legL.rotation.x = 0;
      this.legR.rotation.x = 0;
      this.armL.rotation.x = 0;
      this.armR.rotation.x = 0;
      this.armL.rotation.z = 0.22 * e;
      this.armR.rotation.z = -0.22 * e;
      // Pieds posés sur le matelas (dessus = FLOOR_H + 0,64) : le corps
      // s'allonge au ras du coussin, la tête rejoint l'oreiller.
      this.rig.position.y = 0.6 * e;
      this.rig.rotation.x = -1.47 * e;
      if (Math.abs(this.lieT - prev) > 1e-4) changed = true;
    }

    // — Ancrage des poses sur le meuble —
    // Assis : au centre de l'assise, face au point d'usage (devant le banc,
    // vers le TV pour le canapé). Couché : pieds sur le lit, tête à l'oreiller.
    const poseT = Math.max(this.sitT, this.lieT);
    if (wantSit === 1 || wantLie === 1) this.poseObjId = sim.current?.objectId ?? null;
    if (poseT > 0.001) {
      const poseId = sim.current?.objectId ?? this.poseObjId;
      const p = poseId ? this.objects.find((o) => o.id === poseId) : null;
      if (p) {
        let ax = p.x;
        let az = p.z;
        let ayaw: number;
        if (this.lieT > 0.001) {
          const rot = p.rot ?? 0;
          const half = (OBJECT_TYPES[p.typeId]?.d ?? 1.8) / 2 + 0.1;
          ax = p.x + Math.sin(rot) * half;
          az = p.z + Math.cos(rot) * half;
          ayaw = rot; // tête = direction locale −z du lit
        } else {
          // Face avant = axe du meuble, jamais la direction d'arrivée : le
          // dossier/le réservoir est DERrière. Banc : dossier en +z local
          // (donc face = rot+π) ; canapé/wc : dossier en −z (face = rot).
          const rot = p.rot ?? 0;
          const backLocalZ = p.typeId === 'banc' ? 1 : -1;
          ayaw = backLocalZ === 1 ? rot + Math.PI : rot;
        }
        const nx = sim.x + (ax - sim.x) * poseT;
        const nz = sim.z + (az - sim.z) * poseT;
        if (Math.abs(nx - this.group.position.x) > 1e-4 || Math.abs(nz - this.group.position.z) > 1e-4) {
          this.group.position.x = nx;
          this.group.position.z = nz;
          changed = true;
        }
        let dy = ayaw - this.facing;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        if (Math.abs(dy) > 1e-3) {
          this.facing += dy * Math.min(1, dtSeconds * 8);
          this.group.rotation.y = this.facing;
          changed = true;
        }
      }
      if (poseT <= 0.001) this.poseObjId = null;
    } else {
      this.poseObjId = null;
    }

    // — Hauteur de sol (dalle intérieure / perron vs jardin) —
    this.groundY += (this.groundYTarget - this.groundY) * Math.min(1, dtSeconds * 8);
    if (Math.abs(this.group.position.y - this.groundY) > 1e-4) {
      this.group.position.y = this.groundY;
      changed = true;
    }

    // — Vie au repos (retour7d) : respiration légère + regards, seulement
    // debout immobile. Calcul à10 Hz : la respiration ne fait pas tourner
    // le rendu à60 image/s (batterie iPhone, docs/02 §3).
    const enMarche = moved && sim.targetX !== null && sim.targetZ !== null;
    const auRepos = !enMarche && this.sitT < 0.01 && this.lieT < 0.01;
    if (auRepos) {
      this.idleAcc += dtSeconds;
      this.lookT -= dtSeconds;
      if (this.lookT <= 0) {
        // Un regard qui dérive de temps en temps, puis revient au centre.
        this.lookT = 2.4 + Math.random() * 3;
        this.lookTarget = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 0.5;
      }
      if (this.idleAcc >= 0.1) {
        this.idleAcc = 0;
        this.rig.position.y = Math.sin(performance.now() * 0.0017) * 0.016;
        this.rig.rotation.y += (this.lookTarget - this.rig.rotation.y) * 0.2;
        changed = true;
      }
    } else {
      this.idleAcc = 0;
      if (Math.abs(this.rig.rotation.y) > 0.001) {
        this.rig.rotation.y += (0 - this.rig.rotation.y) * Math.min(1, dtSeconds * 6);
        changed = true;
      }
    }

    // — Bulle : la conversation (R1) prime, sinon l'icône du besoin
    // critique parle — jamais de texte, standard permanent (rouge =25).
    const critique = worstNeed(sim.besoins);
    const cle: string = sim.social
      ? `soc:${sim.social.actionId}`
      : critique.value < 25
        ? critique.key
        : '';
    if (cle !== this.bubbleKey) {
      this.bubbleKey = cle;
      if (cle) {
        if (!this.bubble) {
          const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
          this.bubble = new THREE.Sprite(mat);
          this.bubble.scale.set(0.5, 0.5, 1);
          this.bubble.position.set(0.5, 2.55, 0);
          this.group.add(this.bubble);
        }
        const mat = this.bubble.material;
        mat.map = this.bubbleTexture(cle);
        mat.needsUpdate = true;
        this.bubble.visible = true;
      } else if (this.bubble) {
        this.bubble.visible = false;
      }
      changed = true;
    }

    return changed;
  }

  /** Texture de bulle : rond blanc + icône du besoin (glyphes partagés). */
  private bubbleTexture(key: string): THREE.CanvasTexture {
    const cached = this.bubbleTextures.get(key);
    if (cached) return cached;
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    // Bulle : rectangle arrondi + petite queue — aucun texte (D18/D36).
    ctx.fillStyle = '#f2f4fa';
    const x = 6;
    const y = 6;
    const w = size - 12;
    const h = size - 26;
    const r = 16;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(38, y + h - 2);
    ctx.lineTo(48, size - 4);
    ctx.lineTo(56, y + h - 2);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    // Conversation : l'action sociale (id « plaisanter »…) n'est PAS une
    // clé de glyphe — on résout son icône (sinon bulle blanche vide,
    // retour joueur « bug des messages »).
    const interne = key.startsWith('soc:')
      ? GLYPHS[SOCIAL_ACTIONS.find((a) => a.id === key.slice(4))?.icon ?? 'chat']
      : GLYPHS[NEED_ICON[key as NeedKey]];
    if (interne) {
      const svg = interne
        .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
        .split('currentColor')
        .join('#1a1d28');
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 26, 14, 44, 44);
        tex.needsUpdate = true;
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    this.bubbleTextures.set(key, tex);
    return tex;
  }

  /** Hauteur cible du sol sous les pieds (FLOOR_H sur la dalle, 0 au jardin). */
  setGroundY(y: number): void {
    this.groundYTarget = y;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const t of this.bubbleTextures.values()) t.dispose();
    this.bubbleTextures.clear();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
  }
}
