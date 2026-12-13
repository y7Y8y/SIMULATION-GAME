/** HUD de jeu : horloge, vitesses, portrait du Sim,8 barres de besoins, émotion.
 *  DOM pur (docs/03 §1) — la vue ne lit que l'état, elle ne le modifie pas. */

import { formatTime } from '../sim/clock';
import { NEED_KEYS, needState, type NeedKey } from '../sim/needs';
import type { GameState } from '../sim/state';
import type { Emotion } from '../sim/mood';

const NEED_LABELS: Record<NeedKey, string> = {
  faim: 'Faim',
  vessie: 'Vessie',
  energie: 'Énergie',
  social: 'Social',
  divertissement: 'Jeu',
  hygiene: 'Hygiène',
  confort: 'Confort',
  environnement: 'Décor',
};

const EMOTION_LABELS: Record<Emotion, string> = {
  bien: 'Bien',
  content: 'Content',
  confiant: 'Confiant',
  concentre: 'Concentré',
  dynamique: 'Dynamique',
  inspire: 'Inspiré',
  joueux: 'Joueux',
  seducteur: 'Séducteur',
  colere: 'En colère',
  triste: 'Triste',
  gene: 'Gêné',
  tendu: 'Tendu',
  malaise: 'Mal à l\'aise',
  ennuyeux: 'Ennuyé',
};

const SPEED_LABELS = ['⏸', '1×', '3×', '8×'] as const;

export class Hud {
  private readonly root: HTMLElement;
  private readonly dayEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly emotionEl: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly speedButtons: HTMLButtonElement[];
  private readonly needFills = new Map<NeedKey, HTMLElement>();
  private readonly debugEl: HTMLElement;
  onSpeedChange: ((speed: 0 | 1 | 2 | 3) => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.innerHTML = '';

    const top = el('div', 'hud-top');
    const clock = el('div', 'card clock-card');
    this.dayEl = el('span', 'clock-day', 'Jour 1');
    this.timeEl = el('span', 'clock-time', '08:00');
    clock.append(this.dayEl, this.timeEl);

    const speeds = el('div', 'card speed-controls');
    this.speedButtons = SPEED_LABELS.map((label, i) => {
      const b = document.createElement('button');
      b.className = 'speed-btn';
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-label', `Vitesse ${label}`);
      b.addEventListener('click', () => this.onSpeedChange?.(i as 0 | 1 | 2 | 3));
      speeds.append(b);
      return b;
    });
    top.append(clock, speeds);

    const bottom = el('div', 'hud-bottom');
    const simCard = el('div', 'card sim-card');
    const header = el('div', 'sim-header');
    this.nameEl = el('span', 'sim-name', 'Sim');
    this.emotionEl = el('span', 'emotion-chip', 'Bien');
    header.append(this.nameEl, this.emotionEl);

    const needs = el('div', 'needs');
    for (const key of NEED_KEYS) {
      const row = el('div', 'need-row');
      row.dataset.state = 'vert';
      const label = el('span', 'need-label', NEED_LABELS[key]);
      const track = el('div', 'need-track');
      const fill = el('div', 'need-fill');
      track.append(fill);
      row.append(label, track);
      needs.append(row);
      this.needFills.set(key, fill);
      // stocke la row pour la couleur d'état
      (fill as HTMLElement & { row?: HTMLElement }).row = row;
    }
    simCard.append(header, needs);
    bottom.append(simCard);

    this.debugEl = el('div', 'debug-stats', '');
    this.debugEl.title = 'Draw calls / triangles (budget : ≤150 dc)';

    this.root.append(top, bottom, this.debugEl);
  }

  /** Met à jour le HUD depuis l'état — appeler seulement si l'état a bougé. */
  update(state: GameState): void {
    const sim = state.sims[0];
    this.dayEl.textContent = `Jour ${state.clock.day}`;
    this.timeEl.textContent = formatTime(state.clock.minuteOfDay);
    this.speedButtons.forEach((b, i) => {
      const active = i === state.speed;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    if (!sim) return;
    this.nameEl.textContent = sim.nom;
    this.emotionEl.textContent = EMOTION_LABELS[sim.emotion];
    this.emotionEl.dataset.emotion = sim.emotion;
    for (const key of NEED_KEYS) {
      const fill = this.needFills.get(key)!;
      const v = sim.besoins[key];
      fill.style.width = `${v.toFixed(0)}%`;
      fill.dataset.state = needState(v);
      const row = (fill as HTMLElement & { row?: HTMLElement }).row;
      if (row) row.dataset.state = needState(v);
    }
  }

  setStats(calls: number, triangles: number): void {
    this.debugEl.textContent = `${calls} dc · ${(triangles / 1000).toFixed(0)}k tris`;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
