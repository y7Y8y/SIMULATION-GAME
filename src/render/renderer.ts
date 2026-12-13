import * as THREE from 'three';
import type { QualitySettings } from './quality';

/** Contexte Three.js : renderer, scène, caméra, lumière, resize, dispose.
 *  Règles : pixel ratio plafonné, pas d'AA,1 lumière directe (docs/03 §7). */

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly canvas: HTMLCanvasElement;
  private readonly quality: QualitySettings;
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87a8c8);
    // Brouillard long : l'herbe s'estompe doucement vers l'horizon (pas de bande blanche)
    this.scene.fog = new THREE.Fog(0x87a8c8, 55, 160);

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
      this.sun.shadow.camera.left = -25;
      this.sun.shadow.camera.right = 25;
      this.sun.shadow.camera.top = 25;
      this.sun.shadow.camera.bottom = -25;
      this.sun.shadow.camera.far = 70;
      this.sun.shadow.bias = -0.0004;
    }
    this.scene.add(this.sun);

    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Draw calls / triangles de la dernière frame (overlay debug + budget docs/03). */
  stats(): { calls: number; triangles: number } {
    const info = this.renderer.info.render;
    return { calls: info.calls, triangles: info.triangles };
  }

  render(): void {
    if (this.disposed) return;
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
