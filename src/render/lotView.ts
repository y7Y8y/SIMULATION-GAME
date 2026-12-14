import * as THREE from 'three';
import { PALETTE } from './palette';
import { FLOOR_H, HOUSE, OBJECT_TYPES, type PlacedObject } from '../sim/objects';

/** Décor du lot — direction artistique stylée (palette unique) + maison à
 *  murs avec coupe automatique (toit/near-walls s'effacent, façon Sims).
 *  Les placements viennent de sim/objects.ts (source unique de vérité). */

interface WallEntry {
  group: THREE.Group;
  normal: THREE.Vector3;
  center: THREE.Vector3;
  /** Fenêtres/cadres : cachés quand le mur passe en coupe. */
  content: THREE.Object3D[];
  transparent: boolean;
}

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

function hipRoofGeometry(halfX: number, halfZ: number, height: number): THREE.BufferGeometry {
  const a: [number, number, number] = [0, height, 0];
  const c0: [number, number, number] = [-halfX, 0, halfZ];
  const c1: [number, number, number] = [halfX, 0, halfZ];
  const c2: [number, number, number] = [halfX, 0, -halfZ];
  const c3: [number, number, number] = [-halfX, 0, -halfZ];
  const tris: Array<[[number, number, number], [number, number, number], [number, number, number]]> = [
    [c0, c1, a],
    [c2, c3, a],
    [c1, c2, a],
    [c3, c0, a],
  ];
  const positions: number[] = [];
  for (const t of tris) for (const v of t) positions.push(v[0], v[1], v[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

// Couleurs réutilisées (zéro allocation dans updateLighting)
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
const tmpVec = new THREE.Vector3();
const HOUSE_CENTER = V(-6, 1.5, -5);

export class LotView {
  readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;

  private readonly sky: THREE.Mesh;
  private readonly skyUniforms: { top: { value: THREE.Color }; bottom: { value: THREE.Color } };
  private readonly stars: THREE.Points;
  private readonly starMat: THREE.PointsMaterial;
  private readonly roof: THREE.Group;
  private readonly walls: WallEntry[] = [];
  private readonly ground: THREE.Mesh;
  private readonly field: THREE.Mesh;
  /** Groupes d'objets interactifs (userData.objId). */
  private readonly furniture: THREE.Group[] = [];
  /** Solides non interactifs (arbre…) — occlusent les taps, ignore le tap. */
  private readonly solids: THREE.Object3D[] = [];
  private lampMat!: THREE.MeshStandardMaterial;
  private windowGlassMat!: THREE.MeshStandardMaterial;
  /** Porte d'entrée : fermée par défaut, s'ouvre quand le Sim approche. */
  private doorHinge!: THREE.Group;
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly clouds: THREE.InstancedMesh;
  private readonly cloudSeeds: CloudSeed[];
  private cloudOffset = 0;
  private readonly pollen: THREE.Points;
  private readonly pollenBase: Float32Array;
  private readonly pollenPhase: Float32Array;
  private pollenTime = 0;
  private cutActive = false;
  /** Emprise verte sous l'objet focalisé (feuille d'action / action en cours). */
  private readonly selectRing: THREE.Mesh;
  /** Anneau de destination du tap au sol (feedback). */
  private readonly tapMarker: THREE.Mesh;
  private tapMarkerStart = -1;
  private selectionKey = '';

  constructor(
    scene: THREE.Scene,
    sun: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    objects: readonly PlacedObject[],
  ) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;

    // ---- Ciel ----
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
        uniforms: { topColor: this.skyUniforms.top, bottomColor: this.skyUniforms.bottom },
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

    // ---- Étoiles ----
    const starPos = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * 140;
      starPos[i * 3 + 1] = Math.cos(phi) * 140;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * 140;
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
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // ---- Sol ----
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.userData.isGround = true;
    this.group.add(this.ground);

    this.field = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: PALETTE.field, roughness: 1 }),
    );
    this.field.rotation.x = -Math.PI / 2;
    this.field.position.y = -0.03;
    this.field.userData.isGround = true;
    this.group.add(this.field);

    // ---- Maison (murs + toit + porte) ----
    this.roof = new THREE.Group();
    this.buildHouse();

    // ---- Chemin, clôture, végétation, meubles ----
    this.buildPath();
    this.buildFence();
    this.buildVegetation(objects);
    this.buildFurniture(objects);
    this.buildTufts();

    // ---- Nuages + pollen ----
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
      new THREE.PointsMaterial({ size: 0.09, color: 0xfff3c4, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.pollen.frustumCulled = false;
    this.group.add(this.pollen);

    // ---- Anneaux de feedback (tap + sélection) ----
    const mkRing = (inner: number, outer: number, color: number, opacity: number): THREE.Mesh => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 36),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 6;
      m.castShadow = false;
      m.receiveShadow = false;
      return m;
    };
    this.selectRing = mkRing(0.5, 0.66, 0x3ecf8e, 0.85);
    this.tapMarker = mkRing(0.3, 0.44, PALETTE.accent, 0.9);
    this.group.add(this.selectRing, this.tapMarker);

    scene.add(this.group);
    this.refreshClouds();
    this.updateLighting(8 * 60);
    this.updateCutawayInternals(false, null);
  }

  // ------------------------------------------------------------ feedback taps

  /** Emprise verte (style Sims) sous l'objet focalisé. Retourne « à redessiner ». */
  setSelection(obj: { x: number; z: number; w: number; d: number; typeId?: string } | null): boolean {
    const key = obj ? `${obj.x}:${obj.z}:${obj.w}:${obj.d}` : '';
    if (key === this.selectionKey) return false;
    this.selectionKey = key;
    if (!obj) {
      this.selectRing.visible = false;
      return true;
    }
    // Anneau en XY pivoté : sx = largeur (x), sy = profondeur (z après rotation)
    const unit = 1.16; // diamètre moyen du ring de base (0.5..0.66 → rayon ~0.58)
    this.selectRing.scale.set((obj.w + 0.45) / unit, (obj.d + 0.45) / unit, 1);
    const ringY =
      obj.typeId !== undefined && OBJECT_TYPES[obj.typeId]?.inside === true
        ? FLOOR_H + 0.03
        : 0.12;
    this.selectRing.position.set(obj.x, ringY, obj.z);
    this.selectRing.visible = true;
    return true;
  }

  /** Cible du tap au sol : anneau qui grandit et s'efface (~0,7 s). */
  showTapMarker(x: number, z: number, y = 0.12): void {
    this.tapMarker.position.set(x, y, z);
    this.tapMarker.visible = true;
    this.tapMarker.scale.set(1, 1, 1);
    this.tapMarkerStart = performance.now();
  }

  /** Anime l'anneau de tap. Retourne « à redessiner ». */
  tickTapMarker(nowMs: number): boolean {
    if (this.tapMarkerStart < 0) return false;
    const t = (nowMs - this.tapMarkerStart) / 700;
    if (t >= 1) {
      this.tapMarker.visible = false;
      this.tapMarkerStart = -1;
      return true;
    }
    const s = 0.55 + t * 1.5;
    this.tapMarker.scale.set(s, s, 1);
    (this.tapMarker.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
    return true;
  }

  // ------------------------------------------------------------------ maison

  private buildHouse(): void {
    const H = 3;
    const wallMatBase = { color: PALETTE.wall, roughness: 0.92, transparent: true, opacity: 1 } as const;
    const trimMat = new THREE.MeshStandardMaterial({ color: PALETTE.wallTrim, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: PALETTE.roof, roughness: 0.85, side: THREE.DoubleSide });
    const doorMat = new THREE.MeshStandardMaterial({ color: PALETTE.door, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: PALETTE.glass,
      roughness: 0.2,
      metalness: 0.15,
      emissive: PALETTE.windowGlow,
      emissiveIntensity: 0,
    });
    this.windowGlassMat = glassMat;

    const darkCableMat = (): THREE.Material =>
      new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.8 });

    const addStatic = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };

    // — Fondations professionnelles —
    // Dalle béton chaude visible en saillie (0,15 autour des murs), faîtage à
    // FLOOR_H ; le sol intérieur affleure la dalle (aucune cuvette en coupe).
    // Trois blocs (gauche / seuil / droite) : le seuil ferme la porte à hauteur
    // du sol fini — on marche dedans sans marche basse.
    const foundationMat = new THREE.MeshStandardMaterial({ color: 0xc7bfb2, roughness: 0.95 });
    addStatic(new THREE.BoxGeometry(3.08, FLOOR_H, 5.5), foundationMat, -8.21, FLOOR_H / 2, -5);
    addStatic(new THREE.BoxGeometry(1.34, FLOOR_H, 5.5), foundationMat, -6, FLOOR_H / 2, -5);
    addStatic(new THREE.BoxGeometry(3.08, FLOOR_H, 5.5), foundationMat, -3.79, FLOOR_H / 2, -5);
    const floor = addStatic(
      new THREE.BoxGeometry(6.8, 0.06, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xd2b184, roughness: 0.9 }),
      -6,
      FLOOR_H - 0.03,
      -5,
    );
    floor.castShadow = false;
    floor.receiveShadow = true;

    // Planches : joints fins qui cassent le aplat du parquet (minutieux)
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xb8946a, roughness: 0.95 });
    for (let i = 1; i <= 5; i++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(6.78, 0.012, 0.022), seamMat);
      seam.position.set(-6, FLOOR_H + 0.004, -7.4 + i * 0.8);
      this.group.add(seam);
    }

    // Finitions de menuiserie (recherchées : fascia/frieze, corner trim,
    // sill, skirting — les détails qui font « pro » sur une façade stylisée)
    const trimWhite = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.85 });
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0xf0e9da, roughness: 0.9 });

    // Création d'un mur : boîte + fenêtres (cadre, verre, meneaux) groupés
    const makeWall = (
      cx: number,
      cz: number,
      sx: number,
      sz: number,
      normal: [number, number, number],
      windows: Array<{ x: number; z: number; ry: number }>,
    ): void => {
      const g = new THREE.Group();
      g.userData.ignore = true;
      const mat = new THREE.MeshStandardMaterial(wallMatBase);
      const box = new THREE.Mesh(new THREE.BoxGeometry(sx, H, sz), mat);
      box.position.set(cx, H / 2, cz);
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
      const content: THREE.Object3D[] = [];
      for (const w of windows) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.34, 0.1), trimMat);
        frame.position.set(w.x, 1.78, w.z);
        frame.rotation.y = w.ry;
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.16, 0.12), glassMat);
        glass.position.copy(frame.position);
        glass.rotation.y = w.ry;
        const mv = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.16, 0.15), trimMat);
        mv.position.copy(frame.position);
        mv.rotation.y = w.ry;
        const mh = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.15), trimMat);
        mh.position.copy(frame.position);
        mh.rotation.y = w.ry;
        // Appui de fenêtre (sill) : dépasse de la façade, redescend la pluie
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.07, 0.16), trimWhite);
        sill.position.set(w.x + normal[0] * 0.04, 1.07, w.z + normal[2] * 0.04);
        sill.rotation.y = w.ry;
        g.add(frame, glass, mv, mh, sill);
        content.push(frame, glass, mv, mh, sill);
      }
      // — Bandeau sous le toit (frieze, extérieur) + plinthe (skirting, intérieur) —
      const horiz = sx >= sz;
      const frieze = new THREE.Mesh(
        new THREE.BoxGeometry(horiz ? sx : 0.05, 0.16, horiz ? 0.05 : sz),
        trimWhite,
      );
      frieze.position.set(cx + normal[0] * 0.12, 2.92, cz + normal[2] * 0.12);
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(horiz ? sx - 0.12 : 0.03, 0.08, horiz ? 0.03 : sz - 0.12),
        skirtMat,
      );
      skirt.position.set(cx - normal[0] * 0.115, FLOOR_H + 0.04, cz - normal[2] * 0.115);
      g.add(frieze, skirt);
      content.push(frieze, skirt);
      this.group.add(g);
      this.walls.push({
        group: g,
        normal: V(normal[0], normal[1], normal[2]),
        center: V(cx, H / 2, cz),
        content,
        transparent: false,
      });
    };

    // Murs (front en2 segments avec la porte au milieu)
    makeWall(-8.085, -2.5, 2.83, 0.2, [0, 0, 1], [{ x: -8.3, z: -2.45, ry: 0 }]);
    makeWall(-3.915, -2.5, 2.83, 0.2, [0, 0, 1], [{ x: -3.7, z: -2.45, ry: 0 }]);
    makeWall(-6, -7.5, 7, 0.2, [0, 0, -1], [{ x: -6, z: -7.55, ry: Math.PI }]);
    makeWall(-9.5, -5, 0.2, 5, [-1, 0, 0], [{ x: -9.45, z: -5, ry: -Math.PI / 2 }]);
    makeWall(-2.5, -5, 0.2, 5, [1, 0, 0], [{ x: -2.45, z: -4.2, ry: Math.PI / 2 }]);

    // Poteaux d'angle (corner trim) : collés à « leur » mur — ils disparaissent
    // avec lui en coupe, jamais de poteau qui flotte.
    const postGeo = new THREE.BoxGeometry(0.14, H - FLOOR_H, 0.14);
    const addPost = (x: number, z: number, wallIndex: number): void => {
      const p = new THREE.Mesh(postGeo, trimWhite);
      p.position.set(x, FLOOR_H + (H - FLOOR_H) / 2, z);
      p.castShadow = true;
      const w = this.walls[wallIndex];
      if (!w) return;
      w.group.add(p);
      w.content.push(p);
    };
    addPost(-9.6, -2.4, 0); // avant ouest
    addPost(-2.4, -2.4, 1); // avant est
    addPost(-9.6, -7.6, 3); // arrière ouest
    addPost(-2.4, -7.6, 4); // arrière est

    // Encadrement de porte (statique)
    addStatic(new THREE.BoxGeometry(0.12, 2.4, 0.26), trimMat, -6.73, 1.2, -2.5);
    addStatic(new THREE.BoxGeometry(0.12, 2.4, 0.26), trimMat, -5.27, 1.2, -2.5);
    addStatic(new THREE.BoxGeometry(1.58, 0.16, 0.26), trimMat, -6, 2.42, -2.5);
    // Le bandeau (frieze) continue au-dessus de la porte : la façade reste d'un
    // seul trait, même en coupe (comme l'encadrement, il tient au seuil).
    addStatic(new THREE.BoxGeometry(1.4, 0.16, 0.05), trimWhite, -6, 2.92, -2.38);

    // Porte d'entrée : FERMÉE par défaut, elle s'ouvre toute seule quand le
    // Sim approche (comme dans The Sims) et se referme derrière lui. Le trou
    // de porte reste toujours marchable — la porte ne bloque jamais le path.
    // Charnière à l'arête gauche de l'ouverture, feuille calée derrière le
    // plan du mur : aucun angle de balayage n'entre dans la maçonnerie.
    const doorHinge = new THREE.Group();
    doorHinge.position.set(-6.67, 0, -2.67);
    doorHinge.rotation.y = 0; // fermée : le feuille remplit l'ouverture
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.34, 2.06, 0.13), doorMat);
    panel.position.set(0.67, 1.31, 0);
    panel.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), trimMat);
    knob.position.set(1.22, 1.15, 0.09);
    doorHinge.add(panel, knob);
    doorHinge.userData.ignore = true;
    doorHinge.userData.door = true; // tap = entrer/sortir (GameApp)
    this.group.add(doorHinge);
    this.doorHinge = doorHinge;

    // Toit + cheminée (groupe unique : disparaît en coupe)
    this.roof.userData.ignore = true;
    const roofMesh = new THREE.Mesh(hipRoofGeometry(4.05, 3.05, 2.1), roofMat);
    roofMesh.position.set(-6, 3, -5);
    roofMesh.castShadow = true;
    this.roof.add(roofMesh);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.4, 0.7), trimMat);
    chimney.position.set(-3.9, 3.9, -6.1);
    chimney.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.26, 0.95), roofMat);
    cap.position.set(-3.9, 5.2, -6.1);
    this.roof.add(chimney, cap);
    this.group.add(this.roof);

    // Perron : même hauteur que la dalle (une seule marche vers le jardin),
    // paillasson posé dessus.
    addStatic(new THREE.BoxGeometry(2.1, FLOOR_H, 1.4), foundationMat, -6, FLOOR_H / 2, -1.92);
    addStatic(new THREE.BoxGeometry(1.0, 0.05, 0.5), roofMat, -6, FLOOR_H + 0.025, -1.6);

    // — Décor intérieur (fixtures : ni cibles de tap ni obstacles de nav) —
    // Tapis du salon (sous le TV/canapé)
    // Tapis à bordure : deux couches (ourlet sombre + champ) — pas un rectangle plat
    const rugBorder = addStatic(
      new THREE.BoxGeometry(2.14, 0.04, 1.64),
      new THREE.MeshStandardMaterial({ color: 0x9c4f3c, roughness: 1 }),
      -5.9,
      FLOOR_H + 0.02,
      -6.3,
    );
    rugBorder.castShadow = false;
    const rug = addStatic(
      new THREE.BoxGeometry(1.94, 0.045, 1.44),
      new THREE.MeshStandardMaterial({ color: 0xc9705a, roughness: 1 }),
      -5.9,
      FLOOR_H + 0.025,
      -6.3,
    );
    rug.castShadow = false;
    // Cadres sur le mur du fond
    addStatic(
      new THREE.BoxGeometry(0.55, 0.7, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xd98b5f, roughness: 0.85 }),
      -7.6,
      2.0,
      -7.36,
    );
    addStatic(
      new THREE.BoxGeometry(0.5, 0.62, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x7fa8d9, roughness: 0.85 }),
      -4.5,
      2.05,
      -7.36,
    );
    // Lustre (l'ampoule partage le matériau des fenêtres → luit la nuit)
    addStatic(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), darkCableMat(), -6, 2.75, -5);
    addStatic(
      new THREE.CylinderGeometry(0.06, 0.3, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.9, side: THREE.DoubleSide }),
      -6,
      2.44,
      -5,
    );
    const bulb = addStatic(new THREE.SphereGeometry(0.09, 10, 8), glassMat, -6, 2.3, -5);
    bulb.castShadow = false;
  }

  // -------------------------------------------------------- coupe (cutaway)

  /** Toit/murs enfoncés quand on approche ou quand le Sim est dedans.
   *  Retourne true si la coupe est active. */
  /** État courant de la coupe (toit/murs) — à resynchroniser à chaque frame. */
  get cutawayActive(): boolean {
    return this.cutActive;
  }

  updateCutaway(camera: THREE.Camera, simInside: boolean): boolean {
    const dist = camera.position.distanceTo(HOUSE_CENTER);
    const cut = simInside || dist < 17;
    if (cut !== this.cutActive) {
      this.cutActive = cut;
      this.updateCutawayInternals(cut, camera);
      return true; // l'état a changé → à redessiner
    }
    if (cut) this.updateCutawayInternals(cut, camera);
    return false;
  }

  private updateCutawayInternals(cut: boolean, camera: THREE.Camera | null): void {
    this.roof.visible = !cut;
    // La porte suit le toit en coupe : elle ne flotte pas devant un mur devenu
    // fantôme.
    if (this.doorHinge) this.doorHinge.visible = !cut;
    for (const w of this.walls) {
      let facing = false;
      if (cut && camera) {
        tmpVec.copy(camera.position).sub(w.center).normalize();
        facing = w.normal.dot(tmpVec) > 0.15;
      }
      const transparent = cut && facing;
      w.transparent = transparent;
      const box = w.group.children[0] as THREE.Mesh | undefined;
      const wallMat = box?.material as THREE.MeshStandardMaterial | undefined;
      if (wallMat) {
        wallMat.opacity = transparent ? 0.12 : 1;
        wallMat.depthWrite = !transparent;
      }
      // Un mur quasi invisible ne doit pas jeter d'ombre pleine
      if (box) box.castShadow = !transparent;
      // Fenêtres du mur : masquées en coupe (comme les Sims)
      for (const c of w.content) {
        c.visible = !transparent;
        (c as THREE.Mesh).castShadow = !transparent;
      }
    }
  }

  /** Cibles de tap selon l'état de coupe (les murs traversables sont exclus). */
  tapTargets(cut: boolean): THREE.Object3D[] {
    const list: THREE.Object3D[] = [this.ground, this.field, ...this.furniture, ...this.solids, this.doorHinge];
    if (cut) {
      for (const w of this.walls) if (!w.transparent) list.push(w.group);
    } else {
      list.push(this.roof);
      for (const w of this.walls) list.push(w.group);
    }
    return list;
  }

  // ------------------------------------------------------------------ builds

  private buildPath(): void {
    const stoneGeo = new THREE.CylinderGeometry(0.8, 0.85, 0.09, 10);
    const stoneMat = new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 0.95 });
    const points: Array<[number, number]> = [];
    const p0 = V(-6, 0, -1.6);
    const p1 = V(-4.6, 0, 7);
    const p2 = V(0, 0, 15.4);
    for (let i = 0; i <= 15; i++) {
      const t = i / 15;
      const u = 1 - t;
      points.push([u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z]);
    }
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, points.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    points.forEach(([x, z], i) => {
      const sc = 0.62 + ((i * 37) % 10) * 0.028;
      q.setFromAxisAngle(V(0, 1, 0), (i * 0.7) % Math.PI);
      s.set(sc, 1, sc * 0.88);
      m.compose(V(x, 0.03, z), q, s);
      stones.setMatrixAt(i, m);
    });
    stones.receiveShadow = true;
    this.group.add(stones);
  }

  private buildFence(): void {
    const H = 16;
    const postGeo = new THREE.BoxGeometry(0.15, 1.05, 0.15);
    const capGeo = new THREE.BoxGeometry(0.21, 0.09, 0.21);
    const fenceMat = new THREE.MeshStandardMaterial({ color: PALETTE.fence, roughness: 0.95 });

    const posts: Array<[number, number, number]> = [];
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

    const railGeo = new THREE.BoxGeometry(1, 0.11, 0.07);
    const rails: Array<{ x: number; z: number; len: number; ry: number; y: number }> = [];
    for (const y of [0.45, 0.82]) {
      rails.push({ x: 0, z: -H, len: 32, ry: 0, y });
      rails.push({ x: -H, z: 0, len: 32, ry: Math.PI / 2, y });
      rails.push({ x: H, z: 0, len: 32, ry: Math.PI / 2, y });
      rails.push({ x: (-H - gate) / 2, z: H, len: H - gate, ry: 0, y });
      rails.push({ x: (H + gate) / 2, z: H, len: H - gate, ry: 0, y });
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

  private buildVegetation(objects: readonly PlacedObject[]): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();

    const trees = objects.filter((o) => o.typeId === 'arbre');
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.26, 1.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    trees.forEach((t, i) => {
      const s = 1;
      m.compose(V(t.x, 0.75 * s, t.z), q, V(s, s, s));
      trunks.setMatrixAt(i, m);
    });
    trunks.castShadow = true;
    this.group.add(trunks);

    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const leafColors = [PALETTE.leaf, PALETTE.leafLight, PALETTE.leafDeep];
    const offsets: Array<[number, number, number, number]> = [
      [0, 2.3, 0, 1.4],
      [0.75, 1.75, 0.3, 0.95],
      [-0.65, 1.85, -0.4, 0.9],
    ];
    const blobs: Array<[number, number, number, number, number]> = [];
    trees.forEach((t, ti) => {
      offsets.forEach(([ox, oy, oz, os], j) => {
        blobs.push([t.x + ox, oy, t.z + oz, os, Math.abs(j + ti) % 3]);
      });
    });
    const foliage = new THREE.InstancedMesh(leafGeo, leafMat, blobs.length);
    blobs.forEach(([x, y, z, s, ci], i) => {
      m.compose(V(x, y, z), q, V(s, s * 0.92, s));
      foliage.setMatrixAt(i, m);
      color.setHex(leafColors[ci]!);
      foliage.setColorAt(i, color);
    });
    foliage.castShadow = true;
    foliage.instanceColor!.needsUpdate = true;
    this.group.add(foliage);

    // Rochers
    const rocks = objects.filter((o) => o.typeId === 'rocher');
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: PALETTE.rock, roughness: 1 });
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
    rocks.forEach((r, i) => {
      q.setFromAxisAngle(V(0, 1, 0), i * 1.3);
      m.compose(V(r.x, 0.28, r.z), q, V(1, 0.7, 1));
      rockMesh.setMatrixAt(i, m);
    });
    q.identity();
    rockMesh.castShadow = true;
    this.group.add(rockMesh);
    for (const r of rocks) this.solids.push(rockMesh); // occlusion de tap (approx.)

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

    // Fleurs en bouquets
    const flowerGeo = new THREE.IcosahedronGeometry(0.13, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const flowerColors = [0xf2a0c0, 0xf2d06a, 0xf5f0e6, 0xf28a6a];
    const flowers: Array<[number, number]> = [];
    const bouquet = (cx: number, cz: number, n: number, seed: number): void => {
      for (let i = 0; i < n; i++) {
        const a = (seed * 1.7 + i * 2.399) % (Math.PI * 2);
        const r = 0.12 + ((seed * 13 + i * 7) % 9) * 0.032;
        flowers.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
    };
    const blooms: Array<[number, number, number]> = [
      [-9.6, -1.75, 5],
      [-8.5, -1.85, 4],
      [-4.9, -1.8, 4],
      [-3.8, -1.7, 5],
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
    blooms.forEach(([x, z, n], i) => bouquet(x, z, n, i + 1));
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

    // Collines lointaines
    const hillGeo = new THREE.IcosahedronGeometry(1, 2);
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x5f9068, roughness: 1 });
    const hills = new THREE.InstancedMesh(hillGeo, hillMat, 4);
    const hillSpots: Array<[number, number, number, number, number]> = [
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

  /** Herbettes instanciées :1 appel de draw pour140 brins (M1.5). */
  private buildTufts(): void {
    const count = 140;
    // Touffes courtes et larges (pas d'aiguilles sombres) + variation de
    // teinte par touffe — la recherche low-poly : « not too thin, scale and
    // color variation » (neta.art, polycount).
    const geo = new THREE.ConeGeometry(0.09, 0.17, 5);
    const mat = new THREE.MeshStandardMaterial({ color: 0x5aa055, roughness: 1 });
    const tufts = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const eul = new THREE.Euler();
    // RNG déterministe (lot identique à chaque lancement)
    let seed = 20261213;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Échantillons du chemin de pierres (même Bézier que buildPath)
    const pathPts: Array<[number, number]> = [];
    for (let i = 0; i <= 15; i++) {
      const t = i / 15;
      const u = 1 - t;
      pathPts.push([u * u * -6 + 2 * u * t * -4.6, u * u * -1.6 + 2 * u * t * 7 + t * t * 15.4]);
    }
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < count * 20) {
      const x = (rnd() * 2 - 1) * 14.4;
      const z = (rnd() * 2 - 1) * 14.4;
      // hors de la maison + hors du chemin de pierres
      const inHouse = x > -10.3 && x < -1.7 && z > -8.3 && z < -1.4;
      const onPath = pathPts.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.35);
      if (inHouse || onPath) continue;
      pos.set(x, 0.085, z);
      eul.set(0, rnd() * Math.PI * 2, 0);
      q.setFromEuler(eul);
      const k = 0.7 + rnd() * 1.1;
      scl.set(k, 0.8 + rnd() * 1.3, k);
      m.compose(pos, q, scl);
      tufts.setMatrixAt(placed, m);
      // Teintes : du vert clair au vert jaunâtre, jamais deux touffes identiques
      const shade = 0.85 + rnd() * 0.35;
      tufts.setColorAt(placed, new THREE.Color(shade * 0.94, shade, shade * 0.86));
      placed++;
    }
    tufts.count = placed;
    tufts.castShadow = false;
    tufts.receiveShadow = true;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    this.group.add(tufts);
  }

  private buildFurniture(objects: readonly PlacedObject[]): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.9 });
    const woodDeepMat = new THREE.MeshStandardMaterial({ color: PALETTE.woodDeep, roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.7, metalness: 0.3 });

    const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    for (const obj of objects) {
      const g = new THREE.Group();
      // Les meubles intérieurs sont posés sur la dalle (FLOOR_H), le reste au
      // niveau du jardin — même plancher pour le Sim (groundY géré côté GameApp).
      const lift = OBJECT_TYPES[obj.typeId]?.inside === true ? FLOOR_H : 0;
      g.position.set(obj.x, lift, obj.z);
      if (obj.rot) g.rotation.y = obj.rot;
      let interactive = false;

      switch (obj.typeId) {
        case 'lit': {
          mesh(g, new THREE.BoxGeometry(1.6, 0.4, 1.9), woodDeepMat, 0, 0.2, 0);
          mesh(g, new THREE.BoxGeometry(1.5, 0.24, 1.8), new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 1 }), 0, 0.52, 0);
          mesh(g, new THREE.BoxGeometry(0.55, 0.14, 0.35), new THREE.MeshStandardMaterial({ color: 0xdfe7f5, roughness: 1 }), 0, 0.7, -0.6);
          // tête de lit : le meuble a une finition, pas juste une caisse
          mesh(g, new THREE.BoxGeometry(1.6, 0.55, 0.1), woodDeepMat, 0, 0.475, -0.95);
          interactive = true;
          break;
        }
        case 'frigo': {
          mesh(g, new THREE.BoxGeometry(0.9, 1.85, 0.9), new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.5, metalness: 0.2 }), 0, 0.925, 0);
          mesh(g, new THREE.BoxGeometry(0.06, 0.5, 0.08), darkMat, 0.32, 1.2, 0.47);
          mesh(g, new THREE.BoxGeometry(0.86, 0.03, 0.03), darkMat, 0, 1.35, 0.46);
          interactive = true;
          break;
        }
        case 'douche': {
          mesh(g, new THREE.BoxGeometry(1.25, 0.14, 1.15), new THREE.MeshStandardMaterial({ color: 0xcfd6dd, roughness: 0.6 }), 0, 0.07, 0);
          const glass = mesh(
            g,
            new THREE.BoxGeometry(0.05, 1.9, 1.15),
            new THREE.MeshStandardMaterial({ color: 0xbfe0ef, transparent: true, opacity: 0.35, roughness: 0.1 }),
            -0.58,
            1.05,
            0,
          );
          glass.castShadow = false;
          mesh(g, new THREE.BoxGeometry(0.09, 2.0, 0.09), darkMat, 0.55, 1.0, -0.5);
          mesh(g, new THREE.BoxGeometry(0.3, 0.08, 0.2), darkMat, 0.4, 2.0, -0.42);
          interactive = true;
          break;
        }
        case 'wc': {
          mesh(g, new THREE.BoxGeometry(0.5, 0.42, 0.65), new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.4 }), 0, 0.21, 0);
          mesh(g, new THREE.BoxGeometry(0.5, 0.55, 0.16), new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.4 }), 0, 0.68, -0.32);
          mesh(g, new THREE.BoxGeometry(0.46, 0.06, 0.6), new THREE.MeshStandardMaterial({ color: 0xd7dbe2, roughness: 0.5 }), 0, 0.45, 0.02);
          interactive = true;
          break;
        }
        case 'tv': {
          mesh(g, new THREE.BoxGeometry(1.4, 0.45, 0.4), woodMat, 0, 0.225, 0);
          const screen = mesh(
            g,
            new THREE.BoxGeometry(1.3, 0.78, 0.07),
            new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.3, emissive: 0x1c2a4a, emissiveIntensity: 0.5 }),
            0,
            1.05,
            0,
          );
          screen.castShadow = false;
          interactive = true;
          break;
        }
        case 'canape': {
          const sofaMat = new THREE.MeshStandardMaterial({ color: 0x6f83a6, roughness: 0.95 });
          mesh(g, new THREE.BoxGeometry(1.9, 0.42, 0.85), sofaMat, 0, 0.31, 0);
          mesh(g, new THREE.BoxGeometry(1.9, 0.55, 0.22), sofaMat, 0, 0.78, -0.32);
          mesh(g, new THREE.BoxGeometry(0.2, 0.5, 0.85), sofaMat, -0.85, 0.5, 0);
          mesh(g, new THREE.BoxGeometry(0.2, 0.5, 0.85), sofaMat, 0.85, 0.5, 0);
          // deux coussins d'assise : la couture du milieu lit « canapé », pas « bloc »
          mesh(g, new THREE.BoxGeometry(0.7, 0.08, 0.74), sofaMat, -0.37, 0.55, 0.03);
          mesh(g, new THREE.BoxGeometry(0.7, 0.08, 0.74), sofaMat, 0.37, 0.55, 0.03);
          interactive = true;
          break;
        }
        case 'banc': {
          mesh(g, new THREE.BoxGeometry(1.7, 0.12, 0.55), woodMat, 0, 0.44, 0);
          const back = mesh(g, new THREE.BoxGeometry(1.7, 0.5, 0.1), woodMat, 0, 0.78, 0.26);
          back.rotation.x = -0.12;
          mesh(g, new THREE.BoxGeometry(0.12, 0.44, 0.5), woodDeepMat, -0.7, 0.22, 0);
          mesh(g, new THREE.BoxGeometry(0.12, 0.44, 0.5), woodDeepMat, 0.7, 0.22, 0);
          // joints de lattes : l'assise lit des planches, pas un bloc
          mesh(g, new THREE.BoxGeometry(0.03, 0.13, 0.55), woodDeepMat, -0.28, 0.44, 0);
          mesh(g, new THREE.BoxGeometry(0.03, 0.13, 0.55), woodDeepMat, 0.28, 0.44, 0);
          interactive = true;
          break;
        }
        case 'planDeTravail': {
          mesh(g, new THREE.BoxGeometry(1.1, 0.8, 0.6), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.85 }), 0, 0.4, 0);
          mesh(g, new THREE.BoxGeometry(1.16, 0.07, 0.66), woodDeepMat, 0, 0.84, 0);
          // Petits objets posés (vie : la cuisine existe)
          mesh(g, new THREE.BoxGeometry(0.16, 0.2, 0.16), new THREE.MeshStandardMaterial({ color: 0xc9705a, roughness: 0.8 }), -0.32, 0.975, 0);
          mesh(g, new THREE.CylinderGeometry(0.13, 0.13, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.5 }), 0.26, 0.9, 0.04);
          mesh(g, new THREE.CylinderGeometry(0.05, 0.07, 0.16, 8), darkMat, 0.02, 0.95, -0.12);
          break;
        }
        case 'plante': {
          mesh(g, new THREE.CylinderGeometry(0.17, 0.13, 0.28, 10), new THREE.MeshStandardMaterial({ color: 0xc96f4a, roughness: 0.9 }), 0, 0.14, 0);
          const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f9e58, roughness: 1 });
          mesh(g, new THREE.SphereGeometry(0.21, 10, 8), leafMat, 0, 0.47, 0);
          mesh(g, new THREE.SphereGeometry(0.15, 9, 7), leafMat, 0.13, 0.6, 0.05);
          mesh(g, new THREE.SphereGeometry(0.13, 9, 7), leafMat, -0.11, 0.58, -0.06);
          break;
        }
        case 'poubelle': {
          mesh(g, new THREE.CylinderGeometry(0.27, 0.22, 0.62, 12), new THREE.MeshStandardMaterial({ color: 0x3f6b4f, roughness: 0.85 }), 0, 0.31, 0);
          mesh(g, new THREE.CylinderGeometry(0.29, 0.29, 0.08, 12), darkMat, 0, 0.65, 0);
          break;
        }
        case 'reverbere': {
          mesh(g, new THREE.CylinderGeometry(0.13, 0.18, 0.3, 8), darkMat, 0, 0.15, 0);
          mesh(g, new THREE.CylinderGeometry(0.055, 0.08, 2.3, 8), darkMat, 0, 1.3, 0);
          this.lampMat = new THREE.MeshStandardMaterial({
            color: 0xfff2cf,
            emissive: PALETTE.windowGlow,
            emissiveIntensity: 0,
            roughness: 0.4,
          });
          mesh(g, new THREE.SphereGeometry(0.21, 10, 8), this.lampMat, 0, 2.55, 0).castShadow = false;
          mesh(g, new THREE.ConeGeometry(0.3, 0.28, 8), darkMat, 0, 2.78, 0);
          break;
        }
        case 'boite': {
          mesh(g, new THREE.BoxGeometry(0.13, 1.0, 0.13), woodDeepMat, 0, 0.5, 0);
          mesh(g, new THREE.BoxGeometry(0.42, 0.3, 0.62), new THREE.MeshStandardMaterial({ color: PALETTE.roof, roughness: 0.8 }), 0, 1.15, 0);
          mesh(g, new THREE.BoxGeometry(0.05, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: PALETTE.accent, roughness: 0.7 }), 0.23, 1.28, -0.15);
          break;
        }
        default:
          break; // arbres/rochers : gérés par buildVegetation
      }

      if (g.children.length === 0) continue; // arbre/rocher : gérés par buildVegetation
      if (interactive) {
        g.userData.objId = obj.id;
        this.furniture.push(g);
      } else {
        g.userData.ignore = true;
        this.solids.push(g);
      }
      this.group.add(g);
    }
  }

  // ------------------------------------------------------------- animation

  advanceTime(simMinutes: number): void {
    this.cloudOffset += simMinutes * 0.05;
    this.pollenTime += simMinutes;
    this.refreshClouds();

    const pos = this.pollen.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < this.pollenPhase.length; i++) {
      const base = i * 3;
      arr[base] = this.pollenBase[base]! + Math.sin(this.pollenTime * 0.08 + this.pollenPhase[i]!) * 1.2;
      arr[base + 1] = this.pollenBase[base + 1]! + Math.sin(this.pollenTime * 0.25 + this.pollenPhase[i]!) * 0.45;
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

  /** Porte d'entrée : ouvre à l'approche du Sim (≈2,4 m), se referme
   *  derrière lui — comportement The Sims. Renvoie true si elle a bougé. */
  updateDoor(dt: number, simX: number, simZ: number): boolean {
    if (!this.doorHinge) return false;
    const dx = simX + 6; // centre de l'ouverture : (-6, -2,5)
    const dz = simZ + 2.5;
    const target = dx * dx + dz * dz < 2.4 * 2.4 ? Math.PI : 0;
    const cur = this.doorHinge.rotation.y;
    const diff = target - cur;
    if (Math.abs(diff) < 0.003) {
      if (cur === target) return false;
      this.doorHinge.rotation.y = target;
      return true;
    }
    this.doorHinge.rotation.y = cur + diff * Math.min(1, dt * 5);
    return true;
  }

  updateLighting(minuteOfDay: number): void {
    const t = minuteOfDay / 1440;
    const sunAngle = (t - 0.25) * Math.PI * 2;
    const daylight = THREE.MathUtils.clamp(Math.sin(sunAngle) * 1.6 + 0.3, 0, 1);
    const dusk = 1 - Math.min(1, Math.abs(daylight - 0.22) * 3.2);
    const night = 1 - daylight;

    // Soleil volontairement moins haut (max y≈21 au lieu de31) : des ombres
    // PLUS LONGUES et lisibles à toute heure (au zénith, elles disparaissaient
    // sous les objets — captures utilisateur11:52).
    this.sun.position.set(Math.cos(sunAngle) * 24, 7 + daylight * 14, 11);
    this.sun.intensity = 0.22 + daylight * 1.55;
    this.sun.color.copy(C_MOON).lerp(C_SUN, daylight).lerp(C_DUSK, dusk * 0.5);
    // Remplissage légèrement réduit : les ombres ressortent (contraste)
    this.hemi.intensity = 0.28 + daylight * 0.55;

    const duskMix = Math.min(1, dusk * 1.15);
    tmpTop.copy(NIGHT_TOP).lerp(DUSK_TOP, duskMix).lerp(DAY_TOP, daylight);
    tmpBottom.copy(NIGHT_BOTTOM).lerp(DUSK_BOTTOM, duskMix).lerp(DAY_BOTTOM, daylight);
    this.skyUniforms.top.value.copy(tmpTop);
    this.skyUniforms.bottom.value.copy(tmpBottom);
    if (this.scene.fog) (this.scene.fog as THREE.Fog).color.copy(tmpBottom);
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(tmpBottom);

    const glow = Math.pow(night, 1.4);
    this.windowGlassMat.emissiveIntensity = glow * 1.05;
    if (this.lampMat) this.lampMat.emissiveIntensity = glow * 1.5;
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
