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

  private dirty = true;
  private rafId = 0;
  private lastTs = 0;
  private running = false;
  private lastStatsTs = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement, seed = Date.now() % 2147483647) {
    const quality = detectQuality();
    this.state = createInitialState(seed);
    this.gameRenderer = new GameRenderer(canvas, quality);
    this.cameraCtl = new OrbitCamera(this.gameRenderer.camera, canvas);
    this.cameraCtl.onChange = () => this.requestRender();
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

    // 1. Simulation (pas fixe)
    const simMinutes = this.acc.tick(dtMs, this.state.speed);
    if (simMinutes > 0) {
      const prevDay = this.state.clock.day;
      step(this.state, simMinutes);
      if (this.state.clock.day !== prevDay) {
        // Événement « nouveau jour » — étendu en M7
      }
      this.hud.update(this.state);
      this.lot.updateLighting(this.state.clock.minuteOfDay);
      this.dirty = true;
    }

    // 2. Amortissements caméra + suivi d'avatar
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
    this.cameraCtl.dispose();
    this.simView.dispose(this.gameRenderer.scene);
    this.lot.dispose();
    this.gameRenderer.dispose();
  }
}
