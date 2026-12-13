import * as THREE from 'three';

/** Décor du lot : sol, grille, maison, clôture, arbres + cycle jour/nuit.
 *  Décor statique, dessiné une fois ; seul l'éclairage change dans le temps. */

const SKY_DAY = new THREE.Color(0x87a8c8);
const SKY_DUSK = new THREE.Color(0xd98a5f);
const SKY_NIGHT = new THREE.Color(0x0e1424);

function makeGridTexture(size = 512, cells = 16): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7fae6f';
  ctx.fillRect(0, 0, size, size);
  const step = size / cells;
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = 4;
  return tex;
}

export class LotView {
  readonly group = new THREE.Group();
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly scene: THREE.Scene;
  private readonly groundMat: THREE.MeshStandardMaterial;
  private readonly skyColor = new THREE.Color();

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;

    // Sol (le lot :32 × 32 unités)
    this.groundMat = new THREE.MeshStandardMaterial({
      map: makeGridTexture(),
      roughness: 0.95,
      metalness: 0,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Herbe plus large autour (décor lointain, hors lot jouable)
    const field = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: 0x6f9c61, roughness: 1 }),
    );
    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.02;
    this.group.add(field);

    // Maison simple (placeholder M0 — remplacée par la construction en M6)
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb4553f, roughness: 0.85 });
    const house = new THREE.Mesh(new THREE.BoxGeometry(7, 3, 5), houseMat);
    house.position.set(-6, 1.5, -5);
    house.castShadow = true;
    house.receiveShadow = true;
    this.group.add(house);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 3.9, 2, 4, 1), roofMat);
    roof.position.set(-6, 4, -5);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.35, 1, 1);
    roof.castShadow = true;
    this.group.add(roof);

    // Clôture (4 longs profils)
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xcbb591, roughness: 0.95 });
    const mkFence = (w: number, d: number, x: number, z: number): void => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, d), fenceMat);
      f.position.set(x, 0.45, z);
      f.castShadow = true;
      f.receiveShadow = true;
      this.group.add(f);
    };
    mkFence(32, 0.3, 0, -16);
    mkFence(32, 0.3, 0, 16);
    mkFence(0.3, 32, -16, 0);
    mkFence(0.3, 32, 16, 0);

    // Arbres (tronc + cime, statiques)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d8a45, roughness: 1 });
    const treeAt = (x: number, z: number, s = 1): void => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.3 * s, 1.6 * s, 6), trunkMat);
      trunk.position.set(x, 0.8 * s, z);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 3 * s, 7), leafMat);
      crown.position.set(x, 2.9 * s, z);
      crown.castShadow = true;
      this.group.add(trunk, crown);
    };
    treeAt(10, -10, 1.2);
    treeAt(12, 9, 0.9);
    treeAt(-11, 8, 1.1);
    treeAt(-2, 12, 0.8);

    // Quelques rochers (bassin de vie, faibles coûts)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b8f94, roughness: 1 });
    const rock = (x: number, z: number, s: number): void => {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      r.position.set(x, s * 0.5, z);
      r.castShadow = true;
      this.group.add(r);
    };
    rock(6, 13, 0.5);
    rock(-13, -12, 0.7);

    scene.add(this.group);
  }

  /** Éclairage selon l'heure de jeu (minuteOfDay 0..1439). */
  updateLighting(minuteOfDay: number): void {
    const t = minuteOfDay / 1440; // 0 minuit … 1 midi ≈ 0.5
    // Position du soleil : arc de0h à 24h
    const angle = (t - 0.25) * Math.PI * 2; // midi → haut
    this.sun.position.set(Math.cos(angle) * 25, Math.max(Math.sin(angle) * 30, -6), 12);

    const daylight = THREE.MathUtils.clamp(Math.sin((t - 0.25) * Math.PI * 2) * 1.6 + 0.35, 0, 1);
    const dusk = 1 - Math.min(1, Math.abs(daylight - 0.25) * 4); // teinte crepusculaire

    this.sun.intensity = 0.15 + daylight * 1.5;
    this.sun.color.setHSL(0.09, 0.55 - daylight * 0.35, 0.55 + daylight * 0.15);
    this.hemi.intensity = 0.25 + daylight * 0.65;

    this.skyColor.copy(SKY_NIGHT).lerp(SKY_DUSK, Math.min(1, dusk * 1.2)).lerp(SKY_DAY, daylight);
    (this.scene.background as THREE.Color).copy(this.skyColor);
    if (this.scene.fog) (this.scene.fog as THREE.Fog).color.copy(this.skyColor);
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
    this.groundMat.map?.dispose();
    this.groundMat.dispose();
  }
}
