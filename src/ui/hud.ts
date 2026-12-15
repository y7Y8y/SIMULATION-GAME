/** HUD : horloge, vitesses, portrait, 8 besoins, émotion, ligne d'action
 *  (libellé + progression + ✕ + pastilles de file) et feuille d'actions.
 *  DOM pur — lecture de l'état uniquement (docs/03 §3).
 *  Mises à jour différées : on ne touche au DOM que si une valeur affichée
 *  change. Zéro emoji : glyphes vectoriels dessinés (identité du jeu,
 *  disposition inspirée des Sims 4 — voir docs/05 D18). */

import { formatTime } from '../sim/clock';
import { NEED_KEYS, needState, type NeedKey } from '../sim/needs';
import type { Emotion } from '../sim/mood';
import type { GameState } from '../sim/state';
import { findObjectType, findPlaced } from '../sim/objects';
import { traitLabel } from '../sim/traits';
import { AUTONOMY_LABELS } from '../sim/autonomy';
import { GLYPHS, NEED_ICON } from './glyphs';

/** Visage d'humeur type Sims 4 : un glyphe SVG par famille (D35). */
type FaceKind = 'smile' | 'sad' | 'angry' | 'worried';
const FACE_KIND: Record<Emotion, FaceKind> = {
  bien: 'smile',
  content: 'smile',
  confiant: 'smile',
  concentre: 'smile',
  dynamique: 'smile',
  inspire: 'smile',
  joueux: 'smile',
  seducteur: 'smile',
  triste: 'sad',
  colere: 'angry',
  gene: 'worried',
  tendu: 'worried',
  malaise: 'worried',
  ennuyeux: 'worried',
};

function faceSvg(emotion: Emotion): string {
  const kind = FACE_KIND[emotion];
  const eyes =
    '<circle cx="5.9" cy="6.7" r="0.9" fill="currentColor" stroke="none"/>' +
    '<circle cx="10.1" cy="6.7" r="0.9" fill="currentColor" stroke="none"/>';
  let mouth: string;
  if (kind === 'smile') mouth = '<path d="M5.2 9.7 Q8 12.2 10.8 9.7"/>';
  else if (kind === 'sad') mouth = '<path d="M5.2 11.1 Q8 8.9 10.8 11.1"/>';
  else if (kind === 'angry')
    mouth = '<path d="M5.2 10.9 Q8 9.3 10.8 10.9"/><path d="M4.5 4.9 L7 5.9 M11.5 4.9 L9 5.9"/>';
  else mouth = '<path d="M5.2 10.5 Q6.6 9.4 8 10.5 T10.8 10.5"/>';
  return (
    '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor"' +
    ' stroke-width="1.3" stroke-linecap="round" aria-hidden="true">' +
    `<circle cx="8" cy="8" r="6.4"/>${eyes}${mouth}</svg>`
  );
}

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

/** Pastille de vitesse : le cycle Pause → ×1 → ×2 → ×3 → Pause. */
const SPEED_LABELS: readonly string[] = ['Pause', '×1', '×2', '×3'];

/** Couleurs d'humeur — carré + texte (pas de pastille). */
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
/** Cible caméra : viseur photo (4 coins + point central) — pas de
 *  réticule de jeu de guerre. */
const FOCUS_SVG =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
  '<path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4H8.5M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3"/>' +
  '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/></svg>';

/** Anneau de durée type Sims 4 : cercle qui se remplit dans le sens horaire
 *  autour du glyphe de l'action en cours (recherche docs/05 D20). */
const RING_C = 2 * Math.PI * 13; // circonférence (r = 13)
const RING_SVG =
  '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">' +
  '<circle cx="16" cy="16" r="13" fill="none" stroke="rgba(255,255,255,0.30)" stroke-width="3"/>' +
  `<circle class="ring-fill" cx="16" cy="16" r="13" fill="none" stroke="#5b8cff" stroke-width="3" stroke-linecap="round" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}" transform="rotate(-90 16 16)"/>` +
  '</svg>';

export interface ActionChoice {
  id: string;
  label: string;
  durationMin: number;
  /** Clé de glyphe (GLYPHS) — jamais un emoji. */
  icon?: string | undefined;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly dayEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly clockIcon: HTMLElement;
  private readonly speedPillEl: HTMLElement;
  private readonly emotionEl: HTMLElement;
  private readonly faceEl: HTMLElement;
  private readonly traitsEl: HTMLElement;
  private readonly moodletsEl: HTMLElement;
  private readonly autoRow: HTMLButtonElement;
  private lastMoodSig = '';
  private readonly nameEl: HTMLElement;
  private readonly avatarEl: HTMLElement;
  private readonly grabEl: HTMLElement;
  private readonly needRows = new Map<NeedKey, HTMLElement>();
  private readonly needFills = new Map<NeedKey, HTMLElement>();
  private readonly actionLine: HTMLElement;
  private readonly actionPillEl: HTMLElement;
  private readonly objectSheet: HTMLElement;
  private readonly objectSheetName: HTMLElement;
  private readonly objectSheetList: HTMLElement;

  onSpeedChange: ((speed: 0 | 1 | 2 | 3) => void) | null = null;
  /** ✕ de la ligne : annule UNIQUEMENT l'action en cours — la file continue. */
  onCancelCurrent: (() => void) | null = null;
  /** Tap sur le cercle de l'action en cours : le jeu dit ce qui se fait. */
  onCurrentTap: (() => void) | null = null;
  /** Tap sur la pastille (le glyphe) : notification d'info — le retrait
   *  = la croix de la pastille (retour7c). */
  onQueuedTap: ((libelle: string) => void) | null = null;
  /** Tap sur la ligne « Autonomie » : cycle basse → moyenne → haute. */
  onAutonomyTap: (() => void) | null = null;
  /** Libellé courant (toast au tap sur le cercle). */
  currentActionText = '';
  /** Tap sur une pastille de file : retire cette seule action. */
  onRemoveQueued: ((objectId: string, actionId: string) => void) | null = null;
  /** Tap sur la ligne « Aller ici » : retire ce déplacement de la file. */
  onRemoveQueuedMove: (() => void) | null = null;
  /** Appelé à chaque fermeture de la feuille d'actions (fermeture, tap, action lancée). */
  onSheetClose: (() => void) | null = null;
  /** Recentrage caméra sur le Sim (bouton cible). */
  onCenterSim: (() => void) | null = null;

  /** Dernier état vu — pour re-rendre au tap sur la pastille (et4d). */
  private lastState: GameState | null = null;

  // Cache des valeurs affichées (DOM write seulement si changement)
  private lastDay = -1;
  private lastTime = '';
  private lastSpeed = -1;
  private lastEmotion = '';
  private lastInitial = '';
  private lastActionKey = '';
  private lastGrabState = '';
  private readonly lastNeeds = new Map<NeedKey, string>();

  constructor(root: HTMLElement) {
    root.innerHTML = '';
    this.root = root;

    const top = el('div', 'hud-top');
    const clock = document.createElement('button');
    clock.type = 'button';
    clock.className = 'clock-card card';
    clock.setAttribute('aria-label', 'Vitesse du jeu — toucher pour changer');
    this.clockIcon = el('span', 'clock-icon');
    this.clockIcon.innerHTML = SUN_SVG;
    const clockText = el('div', 'clock-text');
    this.dayEl = el('span', 'clock-day', 'Jour 1');
    this.timeEl = el('span', 'clock-time', '08:00');
    clockText.append(this.dayEl, this.timeEl);
    this.speedPillEl = el('span', 'speed-pill', SPEED_LABELS[1]);
    clock.append(this.clockIcon, clockText, this.speedPillEl);
    // Horloge = un SEUL bouton : tap = cycle des vitesses (setSpeed).
    clock.addEventListener('click', () => {
      const cur = this.lastSpeed < 0 ? 1 : this.lastSpeed;
      this.onSpeedChange?.(((cur + 1) % 4) as 0 | 1 | 2 | 3);
    });

    // Cible de recentrage : sous l'horloge, coin haut droit (40 px).
    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'cam-focus';
    focusBtn.setAttribute('aria-label', 'Centrer la caméra sur le Sim');
    focusBtn.innerHTML = FOCUS_SVG;
    focusBtn.addEventListener('click', () => this.onCenterSim?.());
    const right = el('div', 'hud-right');
    right.append(clock, focusBtn);

    const bottom = el('div', 'hud-bottom');
    const simCard = el('div', 'card sim-card');
    // Poignée : se déroule les besoins au tap — et prend la couleur du
    // besoin le plus bas (alerte type Sims 4, fiche repliée).
    this.grabEl = el('div', 'sim-grab');
    const header = el('div', 'sim-header');
    this.avatarEl = el('span', 'avatar-dot', '');
    const titleBlock = el('div', 'sim-title');
    this.nameEl = el('span', 'sim-name', 'Sim');
    const moodLine = el('div', 'mood-line');
    this.faceEl = el('span', 'mood-face');
    this.emotionEl = el('span', 'mood-word', 'Bien');
    moodLine.append(this.faceEl, this.emotionEl);
    this.traitsEl = el('div', 'sim-traits', '');
    titleBlock.append(this.nameEl, moodLine, this.traitsEl);
    this.moodletsEl = el('div', 'moodlets');
    header.append(this.avatarEl, titleBlock);
    // Fiche repliée par défaut (écran dégagé) : tap = dérouler les besoins.
    header.addEventListener('click', () => simCard.classList.toggle('expanded'));

    const needs = el('div', 'needs');
    for (const key of NEED_KEYS) {
      const row = el('div', 'need-row');
      row.dataset.state = 'vert';
      const label = el('span', 'need-label');
      label.innerHTML = GLYPHS[NEED_ICON[key]] ?? '';
      label.append(NEED_LABELS[key]);
      const track = el('div', 'need-track');
      const fill = el('div', 'need-fill');
      track.append(fill);
      row.append(label, track);
      needs.append(row);
      this.needRows.set(key, row);
      this.needFills.set(key, fill);
    }

    // Pastille d'actions en haut à GAUCHE (même carte/hauteur que
    // l'horloge) : repliée = action en cours ; tap = dépliée (file +
    // autonomie). La barre du bas disparaît (refonte étape 3).
    const actionPill = el('div', 'action-pill card');
    this.actionPillEl = actionPill;
    this.actionLine = el('div', 'action-strip');
    this.actionLine.hidden = true;
    // Ligne « Autonomie » : bas de la pastille dépliée, tap = cycle.
    this.autoRow = document.createElement('button');
    this.autoRow.type = 'button';
    this.autoRow.className = 'auto-row';
    this.autoRow.addEventListener('click', () => this.onAutonomyTap?.());
    actionPill.append(this.actionLine, this.autoRow);
    // Tap sur le vide de la pastille = déplier/replier ; les boutons
    // internes (cercle, ✕) gèrent leur propre tap.
    actionPill.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('button')) return;
      actionPill.classList.toggle('expanded');
      if (this.lastState) this.renderActionLine(this.lastState);
    });
    simCard.append(this.grabEl, header, this.moodletsEl, needs);
    bottom.append(simCard);
    top.append(actionPill, right);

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

    root.append(top, bottom, this.objectSheet);
  }

  /** Met à jour le HUD — n'écrit dans le DOM que ce qui a réellement changé. */
  update(state: GameState): void {
    this.lastState = state;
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
      this.speedPillEl.textContent = SPEED_LABELS[state.speed] ?? 'Pause';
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
      this.faceEl.innerHTML = faceSvg(sim.emotion);
      this.faceEl.style.color = color;
    }
    if (this.traitsEl.textContent === '') {
      this.traitsEl.textContent = sim.traits.map(traitLabel).join(' · ');
    }
    // Moodlets actifs (top 3) — se reconstruit quand la signature change.
    const moodSig = sim.moodlets
      .map(
        (m) =>
          `${m.source}:${m.intensity}:${
            m.expiresAt !== undefined ? Math.ceil((m.expiresAt - state.timeMinutes) / 15) : 'p'
          }`,
      )
      .join('|');
    if (moodSig !== this.lastMoodSig) {
      this.lastMoodSig = moodSig;
      this.moodletsEl.innerHTML = '';
      const top = [...sim.moodlets].sort((a, b) => b.intensity - a.intensity).slice(0, 3);
      for (const m of top) {
        const chip = el('span', 'mood-chip');
        const dot = el('span', 'mood-chip-dot');
        dot.style.background = EMOTION_COLORS[m.emotion];
        let reste = '';
        if (m.expiresAt !== undefined) {
          const mn = Math.max(0, m.expiresAt - state.timeMinutes);
          reste = mn >= 60 ? ` · ${Math.ceil(mn / 60)} h` : ` · ${Math.ceil(mn)} min`;
        }
        chip.append(dot, `${EMOTION_LABELS[m.emotion]}${reste}`);
        this.moodletsEl.append(chip);
      }
    }
    const autoTexte = `Autonomie · ${AUTONOMY_LABELS[state.autonomyLevel]}`;
    if (this.autoRow.textContent !== autoTexte) this.autoRow.textContent = autoTexte;
    let worst = 100;
    for (const key of NEED_KEYS) {
      const v = sim.besoins[key];
      if (v < worst) worst = v;
      const st = needState(v);
      // Signature largeur+état : la couleur doit basculer même quand
      // l'arrondi de la largeur reste identique (autour des seuils50/25).
      const sig = `${Math.round(v)}|${st}`;
      if (this.lastNeeds.get(key) === sig) continue;
      this.lastNeeds.set(key, sig);
      const fill = this.needFills.get(key)!;
      const row = this.needRows.get(key)!;
      fill.style.width = `${Math.round(v)}%`;
      if (row.dataset.state !== st) row.dataset.state = st;
    }
    // Poignée = alerte besoin (indicateur TS4-style fiche repliée).
    const grabState = needState(worst);
    if (grabState !== this.lastGrabState) {
      this.lastGrabState = grabState;
      this.grabEl.dataset.state = grabState;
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
    this.actionLine.hidden = false;

    const expanded = this.actionPillEl.classList.contains('expanded');
    let key: string;
    let text: string;
    let progress: number | null = null;

    if (sim.current) {
      const placed = findPlaced(state.objects, sim.current.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      const action = type?.actions.find((a) => a.id === sim.current!.actionId);
      key = `cur:${sim.current.objectId}:${sim.current.actionId}`;
      text = `${type?.label ?? 'Action'} — ${action?.label ?? sim.current.actionId}`;
      progress = 1 - sim.current.remaining / sim.current.total;
    } else if (sim.pending) {
      const placed = findPlaced(state.objects, sim.pending.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      key = `pen:${sim.pending.objectId}:${sim.pending.actionId}`;
      text = `${type?.label ?? 'Action'} — en route…`;
    } else if (sim.path.length > 0) {
      key = 'walk';
      text = 'Déplacement…';
    } else {
      // Repliée comme dépliée : « Alex décide » quand rien n'est en cours.
      key = 'idle';
      text = 'Alex décide';
    }

    const queueKey = sim.queue
      .map((q) => ('move' in q ? `mv:${q.move.x}:${q.move.z}` : `${q.objectId}:${q.actionId}`))
      .join('|');
    // Signature = état de pliage + action + file + niveau d'autonomie
    // (l'autonomie s'affiche dans la pastille dépliée).
    const fullKey = `${expanded ? 'x' : 'c'}|${key}|${queueKey}|a${state.autonomyLevel}`;
    if (fullKey !== this.lastActionKey) {
      this.lastActionKey = fullKey;
      this.actionLine.innerHTML = '';
      const ref = sim.current ?? sim.pending;
      const walking = !ref && sim.path.length > 0;
      if (ref || walking) {
        const unit = el('div', 'current-unit');
        const circle = document.createElement('button');
        circle.type = 'button';
        circle.className = 'current-circle';
        circle.innerHTML = RING_SVG;
        if (walking) {
          const g = el('span', 'action-glyph');
          g.innerHTML = GLYPHS.deplacement ?? '';
          circle.append(g);
        } else if (ref) {
          const placed = findPlaced(state.objects, ref.objectId);
          const type = placed ? findObjectType(placed.typeId) : null;
          const action = type?.actions.find((a) => a.id === ref.actionId);
          const glyph = action?.icon ? GLYPHS[action.icon] : undefined;
          if (glyph) {
            const g = el('span', 'action-glyph');
            g.innerHTML = glyph;
            circle.append(g);
          }
        }
        circle.title = text;
        circle.addEventListener('click', () => this.onCurrentTap?.());
        unit.append(circle);
        // ✕ visible UNIQUEMENT en mode déplié (retour replié = sans croix).
        if (expanded) {
          const cancel = document.createElement('button');
          cancel.type = 'button';
          cancel.className = 'current-cancel';
          cancel.setAttribute('aria-label', 'Annuler l’action');
          cancel.textContent = '✕';
          cancel.addEventListener('click', () => this.onCancelCurrent?.());
          unit.append(cancel);
        }
        this.actionLine.append(unit);
        this.currentActionText = text;
      } else {
        this.actionLine.append(el('div', 'action-decide', 'Alex décide'));
        this.currentActionText = '';
      }
      if (expanded && sim.queue.length > 0) {
        // File verticale : chaque pastille porte SA croix — tap glyphe =
        // notification d'info, tap ✕ = retirer (retour7c).
        const list = el('div', 'queue-list');
        for (const q of sim.queue) {
          if ('move' in q) {
            const item = el('div', 'q-item');
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'q-dot';
            dot.innerHTML = GLYPHS.deplacement ?? '';
            dot.title = 'Aller ici';
            dot.setAttribute('aria-label', 'Voir le déplacement');
            dot.addEventListener('click', () => this.onQueuedTap?.('Aller ici'));
            const croix = document.createElement('button');
            croix.type = 'button';
            croix.className = 'q-item-x';
            croix.textContent = '✕';
            croix.setAttribute('aria-label', 'Retirer le déplacement');
            croix.addEventListener('click', () => this.onRemoveQueuedMove?.());
            item.append(dot, croix);
            list.append(item);
            continue;
          }
          const placed = findPlaced(state.objects, q.objectId);
          const type = placed ? findObjectType(placed.typeId) : null;
          const action = type?.actions.find((a) => a.id === q.actionId);
          const glyph = action?.icon ? GLYPHS[action.icon] : undefined;
          if (!action || !glyph) continue;
          const libelle = `${type?.label ?? ''} — ${action.label}`;
          const item = el('div', 'q-item');
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'q-dot';
          dot.innerHTML = glyph;
          dot.title = libelle;
          dot.setAttribute('aria-label', `Voir : ${action.label}`);
          dot.addEventListener('click', () => this.onQueuedTap?.(libelle));
          const croix = document.createElement('button');
          croix.type = 'button';
          croix.className = 'q-item-x';
          croix.textContent = '✕';
          croix.setAttribute('aria-label', `Retirer : ${action.label}`);
          croix.addEventListener('click', () => this.onRemoveQueued?.(q.objectId, q.actionId));
          item.append(dot, croix);
          list.append(item);
        }
        this.actionLine.append(list);
      }
    }
    if (progress !== null) {
      const ringFill = this.actionLine.querySelector<HTMLElement>('.ring-fill');
      if (ringFill) ringFill.style.strokeDashoffset = String(RING_C * (1 - progress));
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
      const glyph = action.icon ? GLYPHS[action.icon] : undefined;
      if (glyph) {
        const g = el('span', 'oa-icon');
        g.innerHTML = glyph;
        left.append(g);
      }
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
