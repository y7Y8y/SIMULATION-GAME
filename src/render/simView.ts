import * as THREE from 'three';
import type { SimState } from '../sim/state';
import type { Emotion } from '../sim/mood';
import { PALETTE } from './palette';

/** Couleur du plumbob selon l'émotion dominante (codes couleurs originaux). */
const PLUMBOB_COLORS: Record<Emotion, number> = {
  bien: 0x5ad66a,
  content: 0x5ad66a,
  confiant: 0x4fd6c0,
  concentre: 0x4fa8f2,
  dynamique: 0xf2d64f,
  inspire: 0xb47af2,
  joueux: 0xf28a4f,
  seducteur: 0xf25fa8,
  colere: 0xf25f5f,
  triste: 0x6f8af2,
  gene: 0xf2a84f,
  tendu: 0xf27f4f,
  malaise: 0xa85ff2,
  ennuyeux: 0x93a3b8,
};

/** Avatar articulé stylisé (tête grosse, proportions chaleureuses).
 *  Animation : marche (jambes/bras/oscillation) — à l'arrêt, pose neutre
 *  (l'idle continu serait un coût batterie inutile, docs/02 §3).
 *  En M3 : remplacement par un modèle glTF skeletté (docs/05 D5). */

export class SimView {
  readonly group = new THREE.Group();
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

  constructor(scene: THREE.Scene, sim: SimState) {
    const skin = new THREE.MeshStandardMaterial({ color: PALETTE.skin, roughness: 0.85 });
    const shirt = new THREE.MeshStandardMaterial({ color: PALETTE.shirt, roughness: 0.8 });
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

    // Anneau de sélection (accent UI)
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.44, 0.56, 26),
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

    // Poses d'action : assis (banc/canapé) ou couché (lit)
    const actionId = sim.current?.actionId;
    const wantSit = actionId === 'asseoir' ? 1 : 0;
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
      this.rig.position.y = -0.3 * e;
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
      this.rig.position.y = 0.5 * e;
      this.rig.rotation.x = -1.47 * e;
      if (Math.abs(this.lieT - prev) > 1e-4) changed = true;
    }

    return changed;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
  }
}
