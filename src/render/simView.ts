import * as THREE from 'three';
import type { SimState } from '../sim/state';

/** Avatar de Sim (placeholder stylisé M0 : capsule + ombre tâche).
 *  En M3 il sera remplacé par un modèle squeletté animé (glTF, docs/05 D5). */

export class SimView {
  readonly group = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly shadow: THREE.Mesh;
  private currentX: number;
  private currentZ: number;

  constructor(scene: THREE.Scene, sim: SimState) {
    this.currentX = sim.x;
    this.currentZ = sim.z;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4f7dd9, roughness: 0.7 });
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 4, 10), bodyMat);
    this.body.position.y = 1.0;
    this.body.castShadow = true;
    this.group.add(this.body);

    // Tête
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.8 }),
    );
    head.position.y = 1.85;
    head.castShadow = true;
    this.group.add(head);

    // Ombre tâche (fonctionne même sans shadow maps)
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.02;
    this.group.add(this.shadow);

    this.group.position.set(sim.x, 0, sim.z);
    scene.add(this.group);
  }

  /** Suit la position logique de l'état (interpolation douce).
   *  Retourne true encore en mouvement (→ dirty flag). */
  sync(sim: SimState, dtSeconds: number): boolean {
    const k = 1 - Math.pow(0.0001, dtSeconds); // approche exponentielle
    const dx = sim.x - this.currentX;
    const dz = sim.z - this.currentZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.005 && Math.abs(this.currentX - sim.x) < 0.01) {
      this.currentX = sim.x;
      this.currentZ = sim.z;
      this.group.position.x = sim.x;
      this.group.position.z = sim.z;
      return false;
    }
    this.currentX += dx * k;
    this.currentZ += dz * k;
    this.group.position.x = this.currentX;
    this.group.position.z = this.currentZ;
    if (dist > 0.01) {
      this.group.rotation.y = Math.atan2(dx, dz);
    }
    return true;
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
