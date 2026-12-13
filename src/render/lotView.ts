import * as THREE from 'three';
import { PALETTE } from './palette';

/** Décor du lot — direction artistique stylée chaude (palette unique).
 *  Tout est statique sauf : cycle jour/nuit, nuages, pollen (liés au temps de jeu).
 *  Budget : ~45 draw calls (instanciations pour herbe fleuries, clôture, arbres). */

interface CloudSeed {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

function grassTexture(size = 512): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7cb773';
  ctx.fillRect(0, 0, size, size);
  // Taches d'herbe plus profondes (profondeur sans grille)
  for (let i = 0; i < 20; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 45 + Math.random() * 95;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(95,150,88,0.5)');
    g.addColorStop(1, 'rgba(95,150,88,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Herbettes
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = Math.random();
    ctx.fillStyle =
      shade < 0.33 ? 'rgba(122,190,112,0.5)' : shade < 0.66 ? 'rgba(90,145,84,0.45)' : 'rgba(150,205,135,0.4)';
    ctx.fillRect(x, y, 1.5, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Toit en pyramide rectangulaire (4 pans) — évite l'« étagère » carton. */
function hipRoofGeometry(halfX: number, halfZ: number, height: number): THREE.BufferGeometry {
  const a: [number, number, number] = [0, height, 0];
  const c0: [number, number, number] = [-halfX, 0, halfZ];
  const c1: [number, number, number] = [halfX, 0, halfZ];
  const c2: [number, number, number] = [halfX, 0, -halfZ];
  const c3: [number, number, number] = [-halfX, 0, -halfZ];
  const tris: Array<[[number, number, number], [number, number, number], [number, number, number]]> = [
    [c0, c1, a], // avant (+z)
    [c2, c3, a], // arrière (−z)
    [c1, c2, a], // droite (+x)
    [c3, c0, a], // gauche (−x)
  ];
  const positions: number[] = [];
  for (const t of tris) for (const v of t) positions.push(v[0], v[1], v[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

// Couleurs réutilisées (zéro allocation dans updateLighting — docs/03 §7)
const C_MOON = new THREE.Color(0x9db4ff);
const C_SUN = new THREE.Color(0xfff1dd);
const C_DUSK = new THREE.Color(0xffd9a8);
const DAY_TOP = new THREE.Color(PALETTE.skyDayTop);
const DAY_BOTTOM = new THREE.Color(PALETTE.skyDayBottom);
const DUSK_TOP = new THREE.Color(PALETTE.skyDuskTop);
const DUSK_BOTTOM = new THREE.Color(PALETTE.skyDuskBottom);
const NIGHT_TOP = new THREE.Color(PALETTE.skyNightTop);
const NIGHT_BOTTOM = new THREE.Color(PALETTE.skyNightBottom);
const tmpTop = new THREE.Color();
const tmpBottom = new THREE.Color();

export class LotView {
  readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;

  private readonly sky: THREE.Mesh;
  private readonly skyUniforms: { top: { value: THREE.Color }; bottom: { value: THREE.Color } };
  private readonly stars: THREE.Points;
  private readonly starMat: THREE.PointsMaterial;
  // Assignés par les build*() appelés depuis le constructeur
  private windowsMat!: THREE.MeshStandardMaterial;
  private lampMat!: THREE.MeshStandardMaterial;
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudSeeds: CloudSeed[];
  private cloudOffset = 0;
  private readonly pollen: THREE.Points;
  private readonly pollenBase: Float32Array;
  private readonly pollenPhase: Float32Array;
  private pollenTime = 0;

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;

    // ---- Ciel dégradé (dôme) ----
    this.skyUniforms = {
      top: { value: new THREE.Color(PALETTE.skyDayTop) },
      bottom: { value: new THREE.Color(PALETTE.skyDayBottom) },
    };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(150, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          topColor: this.skyUniforms.top,
          bottomColor: this.skyUniforms.bottom,
        },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vP;
          void main(){
            float h = normalize(vP).y;
            float t = smoothstep(-0.08, 0.5, h);
            gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
          }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    // ---- Étoiles (nuit) ----
    const starPos = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42; // hémisphère supérieur
      const r = 140;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 1.7,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      sizeAttenuation: true,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // ---- Sol : herbe sans grille ----
    const groundMat = new THREE.MeshStandardMaterial({
      map: grassTexture(),
      roughness: 1,
      metalness: 0,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    const field = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: PALETTE.field, roughness: 1 }),
    );
    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.03;
    this.group.add(field);

    // ---- Chemin en pierres (porche → portail) ----
    this.buildPath();

    // ---- Maison ----
    this.buildHouse();

    // ---- Clôture ----
    this.buildFence();

    // ---- Végétation instanciée ----
    this.buildVegetation();

    // ---- Accessoires ----
    this.buildProps();

    // ---- Nuages + pollen (animés par le temps de jeu) ----
    this.cloudSeeds = [
      { x: -34, y: 27, z: -18, sx: 3.4, sy: 1.1, sz: 2.0 },
      { x: -27, y: 28.5, z: -15, sx: 2.2, sy: 0.9, sz: 1.5 },
      { x: -40, y: 26, z: -21, sx: 2.6, sy: 0.85, sz: 1.6 },
      { x: 8, y: 31, z: -30, sx: 3.8, sy: 1.25, sz: 2.2 },
      { x: 17, y: 32, z: -27, sx: 2.4, sy: 0.95, sz: 1.6 },
      { x: 0, y: 30, z: -33, sx: 2.8, sy: 1.0, sz: 1.8 },
      { x: 36, y: 25, z: 6, sx: 3.0, sy: 1.0, sz: 1.9 },
      { x: 43, y: 26.5, z: 9, sx: 2.1, sy: 0.8, sz: 1.4 },
      { x: 30, y: 24.5, z: 3, sx: 2.4, sy: 0.85, sz: 1.5 },
    ];
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      emissive: 0xdfe8ff,
      emissiveIntensity: 0.3,
      fog: true,
    });
    this.clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), this.cloudMat, this.cloudSeeds.length);
    this.clouds.frustumCulled = false;
    this.group.add(this.clouds);

    const pollenCount = 55;
    this.pollenBase = new Float32Array(pollenCount * 3);
    this.pollenPhase = new Float32Array(pollenCount);
    for (let i = 0; i < pollenCount; i++) {
      this.pollenBase[i * 3] = (Math.random() - 0.5) * 28;
      this.pollenBase[i * 3 + 1] = 0.4 + Math.random() * 3.4;
      this.pollenBase[i * 3 + 2] = (Math.random() - 0.5) * 28;
      this.pollenPhase[i] = Math.random() * Math.PI * 2;
    }
    const pollenGeo = new THREE.BufferGeometry();
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(this.pollenBase.slice(), 3));
    this.pollen = new THREE.Points(
      pollenGeo,
      new THREE.PointsMaterial({
        size: 0.09,
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.pollen.frustumCulled = false;
    this.group.add(this.pollen);

    scene.add(this.group);
    this.refreshClouds();
    this.updateLighting(8 * 60);
  }

  // ------------------------------------------------------------------ builds

  private buildPath(): void {
    const stoneGeo = new THREE.CylinderGeometry(0.8, 0.85, 0.09, 10);
    const stoneMat = new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 0.95 });
    const points: Array<[number, number]> = [];
    // Courbe de Bézier : porche (−6,−1.6) → portail (0,15.4)
    const p0 = V(-6, 0, -1.6);
    const p1 = V(-4.6, 0, 7);
    const p2 = V(0, 0, 15.4);
    for (let i = 0; i <= 15; i++) {
      const t = i / 15;
      const u = 1 - t;
      const x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
      const z = u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z;
      points.push([x, z]);
    }
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, points.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    points.forEach(([x, z], i) => {
      const sc = 0.62 + ((i * 37) % 10) * 0.028; // variations déterministes
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 0.7) % Math.PI);
      s.set(sc, 1, sc * 0.88);
      m.compose(V(x, 0.03, z), q, s);
      stones.setMatrixAt(i, m);
    });
    stones.receiveShadow = true;
    this.group.add(stones);
  }

  private buildHouse(): void {
    const hx = -6;
    const hz = -5;
    const W = 7;
    const D = 5;
    const H = 3;

    const wallMat = new THREE.MeshStandardMaterial({ color: PALETTE.wall, roughness: 0.92 });
    const trimMat = new THREE.MeshStandardMaterial({ color: PALETTE.wallTrim, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({
      color: PALETTE.roof,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const doorMat = new THREE.MeshStandardMaterial({ color: PALETTE.door, roughness: 0.8 });

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };

    // Murs + soubassement
    add(new THREE.BoxGeometry(W, H, D), wallMat, hx, H / 2, hz);
    add(new THREE.BoxGeometry(W + 0.3, 0.32, D + 0.3), trimMat, hx, 0.16, hz);

    // Toit à4 pans avec débord
    const roof = new THREE.Mesh(hipRoofGeometry(W / 2 + 0.55, D / 2 + 0.55, 2.1), roofMat);
    roof.position.set(hx, H, hz);
    roof.castShadow = true;
    this.group.add(roof);

    // Cheminée + chapeau
    add(new THREE.BoxGeometry(0.7, 2.4, 0.7), trimMat, hx + 2.1, 3.9, hz - 1.1);
    add(new THREE.BoxGeometry(0.95, 0.26, 0.95), roofMat, hx + 2.1, 5.2, hz - 1.1);

    // Porte + encadrement + poignée + marches
    add(new THREE.BoxGeometry(1.34, 2.3, 0.09), trimMat, hx, 1.15, hz + D / 2 + 0.03);
    add(new THREE.BoxGeometry(1.1, 2.1, 0.13), doorMat, hx, 1.05, hz + D / 2 + 0.07);
    const knob = add(new THREE.SphereGeometry(0.055, 8, 6), trimMat, hx + 0.38, 1.02, hz + D / 2 + 0.15);
    knob.castShadow = false;
    add(new THREE.BoxGeometry(2.1, 0.2, 1.2), trimMat, hx, 0.1, hz + D / 2 + 0.62);
    add(new THREE.BoxGeometry(1.0, 0.06, 0.55), roofMat, hx, 0.23, hz + D / 2 + 0.55);

    // Fenêtres : cadres + verres instanciés (verre lumineux la nuit)
    const frameGeo = new THREE.BoxGeometry(1.2, 1.34, 0.1);
    const glassGeo = new THREE.BoxGeometry(1.02, 1.16, 0.12);
    const glassMat = new THREE.MeshStandardMaterial({
      color: PALETTE.glass,
      roughness: 0.2,
      metalness: 0.15,
      emissive: PALETTE.windowGlow,
      emissiveIntensity: 0,
    });
    this.windowsMat = glassMat;

    const windowSlots: Array<{ x: number; z: number; ry: number }> = [
      { x: hx - 2.3, z: hz + D / 2 + 0.05, ry: 0 },
      { x: hx + 2.3, z: hz + D / 2 + 0.05, ry: 0 },
      { x: hx, z: hz - D / 2 - 0.05, ry: Math.PI },
      { x: hx - W / 2 - 0.05, z: hz, ry: -Math.PI / 2 },
      { x: hx + W / 2 + 0.05, z: hz + 0.8, ry: Math.PI / 2 },
    ];
    const frames = new THREE.InstancedMesh(frameGeo, trimMat, windowSlots.length);
    const glasses = new THREE.InstancedMesh(glassGeo, glassMat, windowSlots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = V(1, 1, 1);
    windowSlots.forEach((slot, i) => {
      q.setFromAxisAngle(V(0, 1, 0), slot.ry);
      m.compose(V(slot.x, 1.78, slot.z), q, one);
      frames.setMatrixAt(i, m);
      glasses.setMatrixAt(i, m);
    });
    frames.castShadow = true;
    this.group.add(frames, glasses);

    // Meneaux (croix blanche) : détail qui casse le « bloc » des fenêtres
    const muntinV = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.07, 1.16, 0.15),
      trimMat,
      windowSlots.length,
    );
    const muntinH = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.02, 0.07, 0.15),
      trimMat,
      windowSlots.length,
    );
    windowSlots.forEach((slot, i) => {
      q.setFromAxisAngle(V(0, 1, 0), slot.ry);
      m.compose(V(slot.x, 1.78, slot.z), q, one);
      muntinV.setMatrixAt(i, m);
      muntinH.setMatrixAt(i, m);
    });
    this.group.add(muntinV, muntinH);
  }

  private buildFence(): void {
    const H = 16; // demi-côté
    const postGeo = new THREE.BoxGeometry(0.15, 1.05, 0.15);
    const capGeo = new THREE.BoxGeometry(0.21, 0.09, 0.21);
    const fenceMat = new THREE.MeshStandardMaterial({ color: PALETTE.fence, roughness: 0.95 });

    const posts: Array<[number, number, number]> = []; // x, z, scale
    const gate = 1.8;
    for (let x = -H; x <= H + 0.01; x += 2) {
      posts.push([x, -H, 1]);
      if (Math.abs(x) > gate + 0.01) posts.push([x, H, Math.abs(Math.abs(x) - gate) < 1 ? 1.2 : 1]);
    }
    for (let z = -H + 2; z <= H - 2 + 0.01; z += 2) {
      posts.push([-H, z, 1]);
      posts.push([H, z, 1]);
    }

    const postMesh = new THREE.InstancedMesh(postGeo, fenceMat, posts.length);
    const capMesh = new THREE.InstancedMesh(capGeo, fenceMat, posts.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    posts.forEach(([x, z, sc], i) => {
      m.compose(V(x, 0.525 * sc, z), q, V(sc, sc, sc));
      postMesh.setMatrixAt(i, m);
      m.compose(V(x, 1.05 * sc + 0.045, z), q, V(sc, 1, sc));
      capMesh.setMatrixAt(i, m);
    });
    postMesh.castShadow = true;
    this.group.add(postMesh, capMesh);

    // Rails (instanciés : géométrie unité, échelle = longueur)
    const railGeo = new THREE.BoxGeometry(1, 0.11, 0.07);
    const rails: Array<{ x: number; z: number; len: number; ry: number; y: number }> = [];
    const ys = [0.45, 0.82];
    for (const y of ys) {
      rails.push({ x: 0, z: -H, len: 32, ry: 0, y }); // dos
      rails.push({ x: -H, z: 0, len: 32, ry: Math.PI / 2, y }); // gauche
      rails.push({ x: H, z: 0, len: 32, ry: Math.PI / 2, y }); // droite
      rails.push({ x: (-H - gate) / 2, z: H, len: H - gate, ry: 0, y }); // avant gauche
      rails.push({ x: (H + gate) / 2, z: H, len: H - gate, ry: 0, y }); // avant droite
    }
    const railMesh = new THREE.InstancedMesh(railGeo, fenceMat, rails.length);
    rails.forEach((r, i) => {
      q.setFromAxisAngle(V(0, 1, 0), r.ry);
      m.compose(V(r.x, r.y, r.z), q, V(r.len, 1, 1));
      railMesh.setMatrixAt(i, m);
    });
    railMesh.castShadow = true;
    this.group.add(railMesh);
  }

  private buildVegetation(): void {
    const trees: Array<[number, number, number]> = [
      [10, -10, 1.2],
      [12.5, 8, 0.95],
      [-12.5, 9.5, 1.1],
      [-2.5, 13, 0.85],
      [13.5, -4, 1.0],
      [-13, -12.5, 1.15],
      [7.5, 12.5, 0.8],
      [-10.5, 13.5, 0.9],
    ];

    // Troncs
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.26, 1.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    trees.forEach(([x, z, s], i) => {
      m.compose(V(x, 0.75 * s, z), q, V(s, s, s));
      trunks.setMatrixAt(i, m);
    });
    trunks.castShadow = true;
    this.group.add(trunks);

    // Feuillages (3 boules par arbre, nuances variées)
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const blobs: Array<[number, number, number, number, number]> = []; // x,y,z,scale,colorIdx
    const offsets: Array<[number, number, number, number]> = [
      [0, 2.3, 0, 1.4],
      [0.75, 1.75, 0.3, 0.95],
      [-0.65, 1.85, -0.4, 0.9],
    ];
    const leafColors = [PALETTE.leaf, PALETTE.leafLight, PALETTE.leafDeep];
    for (const [tx, tz, s] of trees) {
      offsets.forEach(([ox, oy, oz, os], j) => {
        blobs.push([tx + ox * s, oy * s, tz + oz * s, os * s, (j + Math.round(tx)) % 3 < 0 ? 0 : Math.abs((j + Math.round(tx)) % 3)]);
      });
    }
    const foliage = new THREE.InstancedMesh(leafGeo, leafMat, blobs.length);
    const color = new THREE.Color();
    blobs.forEach(([x, y, z, s, ci], i) => {
      m.compose(V(x, y, z), q, V(s, s * 0.92, s));
      foliage.setMatrixAt(i, m);
      color.setHex(leafColors[Math.abs(ci) % 3]!);
      foliage.setColorAt(i, color);
    });
    foliage.castShadow = true;
    foliage.instanceColor!.needsUpdate = true;
    this.group.add(foliage);

    // Buissons
    const bushGeo = new THREE.IcosahedronGeometry(0.62, 1);
    const bushMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const bushSpots: Array<[number, number, number]> = [
      [-9.3, -1.6, 0.85],
      [-2.7, -2.0, 0.7],
      [-8.9, -8.6, 0.75],
      [4.8, 14.4, 0.9],
      [-5.5, 14.5, 0.8],
      [14.4, 2.5, 0.85],
      [-14.4, -4, 0.8],
      [1.8, -14.4, 0.75],
    ];
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushSpots.length);
    bushSpots.forEach(([x, z, s], i) => {
      m.compose(V(x, 0.42 * s, z), q, V(s, s * 0.72, s));
      bushes.setMatrixAt(i, m);
      color.setHex(leafColors[i % 3]!);
      bushes.setColorAt(i, color);
    });
    bushes.castShadow = true;
    bushes.instanceColor!.needsUpdate = true;
    this.group.add(bushes);

    // Fleurs en **bouquets** (jamais éparpillées : ça doit lire comme un jardin)
    const flowerGeo = new THREE.IcosahedronGeometry(0.13, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const flowerColors = [0xf2a0c0, 0xf2d06a, 0xf5f0e6, 0xf28a6a];
    const flowers: Array<[number, number]> = [];
    const bouquet = (cx: number, cz: number, n: number, seed: number): void => {
      for (let i = 0; i < n; i++) {
        const a = (seed * 1.7 + i * 2.399) % (Math.PI * 2); // répartition naturelle
        const r = 0.12 + ((seed * 13 + i * 7) % 9) * 0.032;
        flowers.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
    };
    // Devanture de la maison
    const houseBlooms: Array<[number, number, number]> = [
      [-9.6, -1.75, 5],
      [-8.5, -1.85, 4],
      [-4.9, -1.8, 4],
      [-3.8, -1.7, 5],
    ];
    // Le long du chemin (de part et d'autre)
    const pathBlooms: Array<[number, number, number]> = [
      [-4.4, 2.0, 4],
      [-6.9, 3.2, 4],
      [-2.6, 6.5, 5],
      [-5.1, 7.6, 4],
      [-0.5, 10.6, 4],
      [-3.1, 11.6, 5],
      [1.7, 13.9, 4],
      [-3.5, 14.7, 4],
      [6.2, 14.4, 4],
    ];
    houseBlooms.forEach(([x, z, n], i) => bouquet(x, z, n, i + 1));
    pathBlooms.forEach(([x, z, n], i) => bouquet(x, z, n, i + 7));
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowers.length);
    flowers.forEach(([x, z], i) => {
      const s = 0.85 + ((i * 17) % 7) * 0.07;
      m.compose(V(x, 0.12, z), q, V(s, s, s));
      flowerMesh.setMatrixAt(i, m);
      color.setHex(flowerColors[i % flowerColors.length]!);
      flowerMesh.setColorAt(i, color);
    });
    flowerMesh.instanceColor!.needsUpdate = true;
    this.group.add(flowerMesh);

    // Rochers
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: PALETTE.rock, roughness: 1 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 3);
    const rockSpots: Array<[number, number, number]> = [
      [6.4, 13.4, 0.8],
      [-13.6, -12.8, 1.1],
      [14.2, -13.5, 0.7],
    ];
    rockSpots.forEach(([x, z, s], i) => {
      q.setFromAxisAngle(V(0, 1, 0), i * 1.3);
      m.compose(V(x, 0.25 * s, z), q, V(s, s * 0.7, s));
      rocks.setMatrixAt(i, m);
    });
    q.identity();
    rocks.castShadow = true;
    this.group.add(rocks);

    // Collines lointaines : un horizon qui respire (fini la bande vide)
    const hillGeo = new THREE.IcosahedronGeometry(1, 2);
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x5f9068, roughness: 1 });
    const hills = new THREE.InstancedMesh(hillGeo, hillMat, 4);
    const hillSpots: Array<[number, number, number, number, number]> = [
      // x, z, largeur, hauteur, rotation
      [-95, -60, 58, 16, 0.3],
      [85, -90, 68, 19, 1.2],
      [-75, 100, 52, 14, 2.1],
      [110, 60, 62, 17, 0.8],
    ];
    hillSpots.forEach(([x, z, sx, sy, rot], i) => {
      q.setFromAxisAngle(V(0, 1, 0), rot);
      m.compose(V(x, -sy * 0.35, z), q, V(sx, sy, sx * 0.75));
      hills.setMatrixAt(i, m);
    });
    q.identity();
    this.group.add(hills);
  }

  private buildProps(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.9 });
    const woodDeepMat = new THREE.MeshStandardMaterial({ color: PALETTE.woodDeep, roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.7, metalness: 0.3 });

    const add = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      parent: THREE.Object3D = this.group,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Banc au bord du chemin — face à la caméra (on voit l'assise, pas le dossier)
    const bench = new THREE.Group();
    bench.position.set(4.8, 0, 9.6);
    bench.rotation.y = -2.35;
    add(new THREE.BoxGeometry(1.7, 0.12, 0.55), woodMat, 0, 0.44, 0, bench);
    const back = add(new THREE.BoxGeometry(1.7, 0.5, 0.1), woodMat, 0, 0.78, 0.26, bench);
    back.rotation.x = -0.12;
    add(new THREE.BoxGeometry(0.12, 0.44, 0.5), woodDeepMat, -0.7, 0.22, 0, bench);
    add(new THREE.BoxGeometry(0.12, 0.44, 0.5), woodDeepMat, 0.7, 0.22, 0, bench);
    this.group.add(bench);

    // Réverbère près du portail (allume la nuit)
    add(new THREE.CylinderGeometry(0.13, 0.18, 0.3, 8), darkMat, 2.7, 0.15, 14.6);
    add(new THREE.CylinderGeometry(0.055, 0.08, 2.3, 8), darkMat, 2.7, 1.3, 14.6);
    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff2cf,
      emissive: PALETTE.windowGlow,
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    add(new THREE.SphereGeometry(0.21, 10, 8), this.lampMat, 2.7, 2.55, 14.6).castShadow = false;
    add(new THREE.ConeGeometry(0.3, 0.28, 8), darkMat, 2.7, 2.78, 14.6);

    // Boîte aux lettres
    add(new THREE.BoxGeometry(0.13, 1.0, 0.13), woodDeepMat, -2.7, 0.5, 14.9);
    add(new THREE.BoxGeometry(0.42, 0.3, 0.62), new THREE.MeshStandardMaterial({ color: PALETTE.roof, roughness: 0.8 }), -2.7, 1.15, 14.9);
    add(new THREE.BoxGeometry(0.05, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: PALETTE.accent, roughness: 0.7 }), -2.47, 1.28, 14.75);
  }

  // ------------------------------------------------------------- animation

  /** Fait avancer nuages et pollen (appelé quand le temps de jeu avance). */
  advanceTime(simMinutes: number): void {
    this.cloudOffset += simMinutes * 0.05;
    this.pollenTime += simMinutes;
    this.refreshClouds();

    const pos = this.pollen.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < this.pollenPhase.length; i++) {
      const base = i * 3;
      arr[base] = this.pollenBase[base]! + Math.sin(this.pollenTime * 0.08 + this.pollenPhase[i]!) * 1.2;
      arr[base + 1] =
        this.pollenBase[base + 1]! + Math.sin(this.pollenTime * 0.25 + this.pollenPhase[i]!) * 0.45;
      arr[base + 2] = this.pollenBase[base + 2]! + Math.cos(this.pollenTime * 0.06 + this.pollenPhase[i]!) * 1.2;
    }
    pos.needsUpdate = true;
  }

  private refreshClouds(): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    this.cloudSeeds.forEach((c, i) => {
      const span = 110;
      let x = c.x + this.cloudOffset;
      x = ((((x + span / 2) % span) + span) % span) - span / 2;
      m.compose(V(x, c.y, c.z), q, V(c.sx, c.sy, c.sz));
      this.clouds.setMatrixAt(i, m);
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  /** Éclairage selon l'heure de jeu — ciel, soleil, fenêtres, lampes, étoiles. */
  updateLighting(minuteOfDay: number): void {
    const t = minuteOfDay / 1440;
    const sunAngle = (t - 0.25) * Math.PI * 2;
    const daylight = THREE.MathUtils.clamp(Math.sin(sunAngle) * 1.6 + 0.3, 0, 1);
    const dusk = 1 - Math.min(1, Math.abs(daylight - 0.22) * 3.2);
    const night = 1 - daylight;

    // Soleil : reste au-dessus de l'horizon (lune douce la nuit)
    this.sun.position.set(Math.cos(sunAngle) * 26, 9 + daylight * 22, 12);
    this.sun.intensity = 0.22 + daylight * 1.55;
    this.sun.color.copy(C_MOON).lerp(C_SUN, daylight).lerp(C_DUSK, dusk * 0.5);
    this.hemi.intensity = 0.3 + daylight * 0.62;

    // Ciel : nuit → crépuscule → jour
    const duskMix = Math.min(1, dusk * 1.15);
    tmpTop.copy(NIGHT_TOP).lerp(DUSK_TOP, duskMix).lerp(DAY_TOP, daylight);
    tmpBottom.copy(NIGHT_BOTTOM).lerp(DUSK_BOTTOM, duskMix).lerp(DAY_BOTTOM, daylight);
    this.skyUniforms.top.value.copy(tmpTop);
    this.skyUniforms.bottom.value.copy(tmpBottom);
    if (this.scene.fog) (this.scene.fog as THREE.Fog).color.copy(tmpBottom);
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(tmpBottom);

    // Vie nocturne : fenêtres, réverbère, étoiles, nuages
    const glow = Math.pow(night, 1.4);
    this.windowsMat.emissiveIntensity = glow * 1.05;
    this.lampMat.emissiveIntensity = glow * 1.5;
    this.starMat.opacity = Math.max(0, night - 0.35) * 1.4;
    this.cloudMat.emissiveIntensity = 0.06 + daylight * 0.3;
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }
}
