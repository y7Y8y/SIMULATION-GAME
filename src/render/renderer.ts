import * as THREE from 'three';
import type { QualitySettings } from './quality';
import { PALETTE } from './palette';

/** Contexte Three.js : renderer, scène, caméra, lumière, resize, dispose.
 *  Règles : pixel ratio plafonné, pas d'AA,1 lumière directe (docs/03 §7).
 *  Ombres (M1.5) : 1024, frustum serré, PCF adouci — mise à jour À LA DEMANDE
 *  (autoUpdate off) : la carte n'est rendue que quand un lanceur bouge. */

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly canvas: HTMLCanvasElement;
  private readonly quality: QualitySettings;
  private shadowsDirty = true;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, quality: QualitySettings) {
    this.canvas = canvas;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // mobile : le DPR compense
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap));
    this.renderer.shadowMap.enabled = quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // rendu à la demande (voir render())
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.skyDayBottom);
    // Brouillard : même teinte que le bas du ciel → pas de bande à l'horizon
    this.scene.fog = new THREE.Fog(PALETTE.skyDayBottom, 55, 160);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    this.camera.position.set(12, 14, 16);
    this.camera.lookAt(0, 0, 0);

    this.hemi = new THREE.HemisphereLight(0xdfeaff, 0x556070, 0.85);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
    this.sun.position.set(15, 25, 10);
    if (quality.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
      // Frustum serré autour du lot (32×32) : des ombres nettes à 1024
      this.sun.shadow.camera.left = -19;
      this.sun.shadow.camera.right = 19;
      this.sun.shadow.camera.top = 19;
      this.sun.shadow.camera.bottom = -19;
      this.sun.shadow.camera.near = 1;
      this.sun.shadow.camera.far = 70;
      this.sun.shadow.camera.updateProjectionMatrix();
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.02;
      this.sun.shadow.radius = 3; // adoucissement PCF
      this.sun.shadow.intensity = 0.9; // ombres pas noires (lumière d'ambiance dedans)
      this.shadowsDirty = true;
    }
    this.scene.add(this.sun);

    this.resize();
  }

  /** Demande une refonte de la carte d'ombre au prochain rendu
   *  (Sim qui marche, coupe du toit, soleil qui tourne…). */
  markShadowsDirty(): void {
    if (this.quality.shadows) this.shadowsDirty = true;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Portrait : le champ horizontal se réduit avec l'aspect — on élargit le
    // FOV vertical pour que le lot reste cadré (iOS ne peut pas forcer le
    // paysage sur iPhone, le jeu s'adapte aux deux orientations).
    this.camera.fov = w / h < 0.9 ? 62 : 50;
    this.camera.updateProjectionMatrix();
  }

  /** Draw calls / triangles de la dernière frame (overlay debug + budget docs/03). */
  stats(): { calls: number; triangles: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, triangles: info.triangles };
  }

  render(): void {
    if (this.disposed) return;
    if (this.quality.shadows) {
      this.renderer.shadowMap.needsUpdate = this.shadowsDirty;
      this.shadowsDirty = false;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.renderer.dispose();
  }
}
