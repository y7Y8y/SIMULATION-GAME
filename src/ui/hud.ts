/** HUD paysage : horloge, vitesses, portrait, 8 besoins, émotion,
 *  ligne d'action (annulable) et feuille d'actions d'un objet.
 *  DOM pur — lecture de l'état uniquement (docs/03 §3).
 *  Mises à jour différées : on ne touche au DOM que si une valeur affichée change. */

import { formatTime } from '../sim/clock';
import { NEED_KEYS, needState, type NeedKey } from '../sim/needs';
import type { Emotion } from '../sim/mood';
import type { GameState } from '../sim/state';
import { findObjectType, findPlaced } from '../sim/objects';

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
  malaise: "Mal à l'aise",
  ennuyeux: 'Ennuyé',
};

const SPEED_LABELS = ['⏸', '1×', '3×', '8×'] as const;

/** Couleurs d'humeur — carré + texte (une pastille par émotion ? non :
 *  on garde un point carré discret, la typo fait le reste). */
const EMOTION_COLORS: Record<Emotion, string> = {
  bien: '#9db8ff',
  content: '#6fe3b4',
  confiant: '#6fe3b4',
  concentre: '#6fe3b4',
  dynamique: '#6fe3b4',
  inspire: '#6fe3b4',
  joueux: '#6fe3b4',
  seducteur: '#6fe3b4',
  colere: '#ff9c9c',
  triste: '#ff9c9c',
  gene: '#ff9c9c',
  tendu: '#ff9c9c',
  malaise: '#ff9c9c',
  ennuyeux: '#ff9c9c',
};

const SUN_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="4.4" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="2.5" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="21.5" y2="12"/><line x1="5.3" y1="5.3" x2="7" y2="7"/><line x1="17" y1="17" x2="18.7" y2="18.7"/><line x1="17" y1="7" x2="18.7" y2="5.3"/><line x1="5.3" y1="18.7" x2="7" y2="17"/></g></svg>';
const MOON_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6 7.2 7.2 0 1 0 20.4 14.6z" fill="currentColor"/></svg>';
const CROSSHAIR_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
  '<path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
  '<circle cx="12" cy="12" r="1.7" fill="currentColor"/></svg>';

export interface ActionChoice {
  id: string;
  label: string;
  durationMin: number;
  icon?: string | undefined;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly dayEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly clockIcon: HTMLElement;
  private readonly emotionEl: HTMLElement;
  private readonly moodDot: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly avatarEl: HTMLElement;
  private readonly queueRow: HTMLElement;
  private readonly speedButtons: HTMLButtonElement[];
  private readonly needRows = new Map<NeedKey, HTMLElement>();
  private readonly needFills = new Map<NeedKey, HTMLElement>();
  private readonly debugEl: HTMLElement;
  private readonly actionLine: HTMLElement;
  private readonly objectSheet: HTMLElement;
  private readonly objectSheetName: HTMLElement;
  private readonly objectSheetList: HTMLElement;

  onSpeedChange: ((speed: 0 | 1 | 2 | 3) => void) | null = null;
  /** ✕ de la ligne : annule UNIQUEMENT l'action en cours — la file continue. */
  onCancelCurrent: (() => void) | null = null;
  /** Tap sur une pastille de file : retire cette seule action. */
  onRemoveQueued: ((objectId: string, actionId: string) => void) | null = null;
  /** Appelé à chaque fermeture de la feuille d'actions (fermeture, tap, action lancée). */
  onSheetClose: (() => void) | null = null;
  /** Recentrage caméra sur le Sim (bouton 🎯). */
  onCenterSim: (() => void) | null = null;

  // Cache des valeurs affichées (DOM write seulement si changement)
  private lastDay = -1;
  private lastTime = '';
  private lastSpeed = -1;
  private lastEmotion = '';
  private lastInitial = '';
  private lastActionKey = '';
  private lastQueueKey = '';
  private readonly lastNeeds = new Map<NeedKey, string>();

  constructor(root: HTMLElement) {
    root.innerHTML = '';
    this.root = root;

    const top = el('div', 'hud-top');
    const clock = el('div', 'card clock-card');
    this.clockIcon = el('span', 'clock-icon');
    this.clockIcon.innerHTML = SUN_SVG;
    const clockText = el('div', 'clock-text');
    this.dayEl = el('span', 'clock-day', 'Jour 1');
    this.timeEl = el('span', 'clock-time', '08:00');
    clockText.append(this.dayEl, this.timeEl);
    clock.append(this.clockIcon, clockText);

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
    // Poignée : signale que la fiche se déroule (besoins) au tap.
    const grab = el('div', 'sim-grab');
    const header = el('div', 'sim-header');
    this.avatarEl = el('span', 'avatar-dot', '');
    const titleBlock = el('div', 'sim-title');
    this.nameEl = el('span', 'sim-name', 'Sim');
    const moodLine = el('div', 'mood-line');
    this.moodDot = el('span', 'mood-dot');
    this.emotionEl = el('span', 'mood-word', 'Bien');
    moodLine.append(this.moodDot, this.emotionEl);
    titleBlock.append(this.nameEl, moodLine);
    header.append(this.avatarEl, titleBlock);
    // Fiche repliée par défaut (écran dégagé) : tap = dérouler les besoins.
    header.addEventListener('click', () => simCard.classList.toggle('expanded'));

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
      this.needRows.set(key, row);
      this.needFills.set(key, fill);
    }

    this.actionLine = el('div', 'action-line');
    this.actionLine.hidden = true;
    // File d'actions : les taps s'empilent déjà dans le moteur — on affiche
    // enfin la suite sous forme de petites icônes.
    this.queueRow = el('div', 'queue-row');
    this.queueRow.hidden = true;
    simCard.append(grab, header, this.actionLine, this.queueRow, needs);
    bottom.append(simCard);

    this.debugEl = el('div', 'debug-stats', '');
    this.debugEl.title = 'Draw calls / triangles (budget : ≤150 dc)';

    // Feuille d'actions d'objet (tap sur meuble)
    this.objectSheet = el('div', 'object-sheet');
    this.objectSheet.hidden = true;
    const sheetHead = el('div', 'object-sheet-head');
    this.objectSheetName = el('span', 'object-name', '');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sheet-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideObjectSheet());
    sheetHead.append(this.objectSheetName, close);
    this.objectSheetList = el('div', 'object-actions');
    this.objectSheet.append(sheetHead, this.objectSheetList);

    // Recentrage caméra sur le Sim : pivot/zoom autour de lui en un tap.
    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'cam-focus';
    focusBtn.setAttribute('aria-label', 'Centrer la caméra sur le Sim');
    focusBtn.innerHTML = CROSSHAIR_SVG;
    focusBtn.addEventListener('click', () => this.onCenterSim?.());

    root.append(top, bottom, this.debugEl, focusBtn, this.objectSheet);
  }

  /** Met à jour le HUD — n'écrit dans le DOM que ce qui a réellement changé. */
  update(state: GameState): void {
    const sim = state.sims[0];

    if (state.clock.day !== this.lastDay) {
      this.lastDay = state.clock.day;
      this.dayEl.textContent = `Jour ${state.clock.day}`;
    }
    const time = formatTime(state.clock.minuteOfDay);
    if (time !== this.lastTime) {
      this.lastTime = time;
      this.timeEl.textContent = time;
      const isDay = state.clock.minuteOfDay >= 6 * 60 && state.clock.minuteOfDay < 19 * 60;
      this.clockIcon.innerHTML = isDay ? SUN_SVG : MOON_SVG;
      this.clockIcon.classList.toggle('night', !isDay);
    }
    if (state.speed !== this.lastSpeed) {
      this.lastSpeed = state.speed;
      this.speedButtons.forEach((b, i) => {
        const active = i === state.speed;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    }
    if (!sim) return;

    const initial = sim.nom.charAt(0).toUpperCase();
    if (initial !== this.lastInitial) {
      this.lastInitial = initial;
      this.avatarEl.textContent = initial;
      this.nameEl.textContent = sim.nom;
    }
    if (sim.emotion !== this.lastEmotion) {
      this.lastEmotion = sim.emotion;
      const color = EMOTION_COLORS[sim.emotion];
      this.emotionEl.textContent = EMOTION_LABELS[sim.emotion];
      this.emotionEl.style.color = color;
      this.moodDot.style.background = color;
    }
    for (const key of NEED_KEYS) {
      const v = sim.besoins[key];
      const w = `${Math.round(v)}`;
      if (this.lastNeeds.get(key) === w) continue;
      this.lastNeeds.set(key, w);
      const fill = this.needFills.get(key)!;
      const row = this.needRows.get(key)!;
      fill.style.width = `${w}%`;
      const st = needState(v);
      if (row.dataset.state !== st) row.dataset.state = st;
    }

    this.renderActionLine(state);
  }

  // ------------------------------------------------------- ligne d'action

  private renderActionLine(state: GameState): void {
    const sim = state.sims[0];
    if (!sim) {
      this.actionLine.hidden = true;
      return;
    }

    // File d'attente : petites icônes (une par action empilée).
    const queueKey = sim.queue.map((q) => `${q.objectId}:${q.actionId}`).join('|');
    if (queueKey !== this.lastQueueKey) {
      this.lastQueueKey = queueKey;
      this.queueRow.innerHTML = '';
      for (const q of sim.queue) {
        const placed = findPlaced(state.objects, q.objectId);
        const type = placed ? findObjectType(placed.typeId) : null;
        const action = type?.actions.find((a) => a.id === q.actionId);
        if (!action?.icon) continue;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'q-chip';
        chip.textContent = action.icon;
        chip.title = `${type?.label ?? ''} — ${action.label}`;
        chip.setAttribute('aria-label', `Retirer : ${action.label}`);
        chip.addEventListener('click', () => this.onRemoveQueued?.(q.objectId, q.actionId));
        this.queueRow.append(chip);
      }
      this.queueRow.hidden = sim.queue.length === 0;
    }

    let key: string;
    let text: string;
    let progress: number | null = null;

    if (sim.current) {
      const placed = findPlaced(state.objects, sim.current.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      const action = type?.actions.find((a) => a.id === sim.current!.actionId);
      key = `cur:${sim.current.objectId}:${sim.current.actionId}`;
      text = `${action?.icon ? action.icon + ' ' : ''}${type?.label ?? 'Action'} — ${action?.label ?? sim.current.actionId}`;
      progress = 1 - sim.current.remaining / sim.current.total;
    } else if (sim.pending) {
      const placed = findPlaced(state.objects, sim.pending.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      const action = type?.actions.find((a) => a.id === sim.pending!.actionId);
      key = `pen:${sim.pending.objectId}:${sim.pending.actionId}`;
      text = `${action?.icon ? action.icon + ' ' : ''}${type?.label ?? 'Action'} — en route…`;
    } else if (sim.path.length > 0) {
      key = 'walk';
      text = 'Déplacement…';
    } else if (sim.queue.length > 0) {
      key = `q:${sim.queue.length}`;
      text = `${sim.queue.length} action(s) en attente`;
    } else {
      if (this.lastActionKey !== 'idle') {
        this.lastActionKey = 'idle';
        this.actionLine.hidden = true;
        this.actionLine.innerHTML = '';
      }
      return;
    }

    if (key !== this.lastActionKey) {
      this.lastActionKey = key;
      this.actionLine.innerHTML = '';
      const label = el('span', 'action-text', text);
      const bar = el('span', 'action-progress');
      const fill = el('span', 'action-fill');
      bar.append(fill);
      bar.hidden = progress === null;
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'action-cancel';
      cancel.setAttribute('aria-label', 'Annuler l’action');
      cancel.textContent = '✕';
      cancel.addEventListener('click', () => this.onCancelCurrent?.());
      this.actionLine.append(label, bar, cancel);
      this.actionLine.hidden = false;
    }
    if (progress !== null) {
      const fill = this.actionLine.querySelector<HTMLElement>('.action-fill');
      if (fill) fill.style.width = `${Math.round(progress * 100)}%`;
    }
  }

  // ------------------------------------------------------- feuille objet

  showObjectSheet(name: string, actions: ActionChoice[], onPick: (actionId: string) => void): void {
    this.objectSheetName.textContent = name;
    this.objectSheetList.innerHTML = '';
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'object-action';
      const dur = action.durationMin > 0 ? `${action.durationMin} min` : 'immédiat';
      const left = el('span', 'oa-left', '');
      if (action.icon) left.append(el('span', 'oa-icon', action.icon));
      left.append(el('span', 'oa-label', action.label));
      const time = el('span', 'oa-dur', dur);
      btn.append(left, time);
      btn.addEventListener('click', () => onPick(action.id));
      this.objectSheetList.append(btn);
    }
    this.objectSheet.hidden = false;
  }

  hideObjectSheet(): void {
    if (!this.objectSheet.hidden) this.onSheetClose?.();
    this.objectSheet.hidden = true;
  }

  setStats(calls: number, triangles: number): void {
    // « v18 » = CACHE_VERSION de public/sw.js : affiché dans les captures
    // pour vérifier quelle version tourne VRAIMENT sur le téléphone.
    this.debugEl.textContent = `${calls} dc · ${Math.round(triangles / 1000)}k tris · v18`;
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
