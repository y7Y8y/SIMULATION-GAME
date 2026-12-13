import * as THREE from 'three';
import { ClockAccumulator } from '../sim/clock';
import { apply, createInitialState, step, type GameState } from '../sim/state';
import { detectQuality } from '../render/quality';
import { GameRenderer } from '../render/renderer';
import { OrbitCamera } from '../render/camera';
import { LotView } from '../render/lotView';
import { SimView } from '../render/simView';
import { Hud } from '../ui/hud';

/** Orchestration : horloge → état pur → vue (lecture) → rendu si « sale ».
 *  Dirty flag : on ne redessine que si le temps a avancé, la caméra bouge
 *  ou un avatar se déplace (budget batterie/chaleur — docs/02 §3). */

export class GameApp {
  readonly state: GameState;
  private readonly gameRenderer: GameRenderer;
  private readonly cameraCtl: OrbitCamera;
  private readonly lot: LotView;
  private readonly simView: SimView;
  private readonly hud: Hud;
  private readonly acc = new ClockAccumulator();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  private dirty = true;
  private rafId = 0;
  private lastTs = 0;
  private running = false;
  private lastStatsTs = 0;
  private disposed = false;

  private toast: HTMLElement | null = null;
  private toastTimer = 0;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement, seed = Date.now() % 2147483647) {
    const quality = detectQuality();
    this.state = createInitialState(seed);
    this.gameRenderer = new GameRenderer(canvas, quality);
    // Cadrage paysage : maison + chemin + Sim dans le champ
    this.cameraCtl = new OrbitCamera(this.gameRenderer.camera, canvas, {
      targetX: -1.5,
      targetZ: 1.5,
      distance: 27,
      azimuth: Math.PI / 4,
      polar: 1.12,
    });
    this.cameraCtl.onChange = () => this.requestRender();
    this.cameraCtl.onTap = (nx, ny) => this.handleTap(nx, ny);
    this.lot = new LotView(this.gameRenderer.scene, this.gameRenderer.sun, this.gameRenderer.hemi);
    this.simView = new SimView(this.gameRenderer.scene, this.state.sims[0]!);
    this.hud = new Hud(hudRoot);
    this.hud.onSpeedChange = (speed) => {
      apply(this.state, { type: 'setSpeed', speed });
      this.hud.update(this.state);
      this.requestRender();
    };
    this.hud.update(this.state);
    this.lot.updateLighting(this.state.clock.minuteOfDay);
  }

  /** Clic sur la scène → le Sim marche vers ce point (plaque horizontale y=0). */
  private handleTap(nx: number, ny: number): void {
    this.hideToast();
    this.ndc.set(nx, ny);
    this.raycaster.setFromCamera(this.ndc, this.gameRenderer.camera);
    const ray = this.raycaster.ray;
    if (Math.abs(ray.direction.y) < 1e-6) return;
    const t = -ray.origin.y / ray.direction.y;
    if (t <= 0) return;
    const x = ray.origin.x + ray.direction.x * t;
    const z = ray.origin.z + ray.direction.z * t;
    apply(this.state, { type: 'moveSimTo', simId: this.state.sims[0]?.id ?? 'sim-1', x, z });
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

    // 1. Simulation (fractionnaire → déplacements fluides)
    const simMinutes = this.acc.tick(dtMs, this.state.speed);
    if (simMinutes > 0) {
      step(this.state, simMinutes);
      this.hud.update(this.state);
      this.lot.updateLighting(this.state.clock.minuteOfDay);
      this.lot.advanceTime(simMinutes);
      this.dirty = true;
    }

    // 2. Amortissements caméra + animation du Sim
    if (this.cameraCtl.update(dt)) this.dirty = true;
    if (this.simView.sync(this.state.sims[0]!, dt)) this.dirty = true;

    // 3. Rendu conditionnel
    if (this.dirty) {
      this.dirty = false;
      this.gameRenderer.render();
      if (ts - this.lastStatsTs > 1000) {
        this.lastStatsTs = ts;
        const s = this.gameRenderer.stats();
        this.hud.setStats(s.calls, s.triangles);
      }
    }

    this.rafId = requestAnimationFrame(this.frame);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.hideToast();
    this.toast?.remove();
    this.cameraCtl.dispose();
    this.simView.dispose(this.gameRenderer.scene);
    this.lot.dispose();
    this.gameRenderer.dispose();
  }
}
