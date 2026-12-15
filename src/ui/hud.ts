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

/** Vitesses : glyphes type Sims 4 (pause + 1/2/3 triangles), pas d'emoji. */
const SPEED_SVG: readonly string[] = [
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor"><rect x="3.6" y="2.8" width="3" height="10.4" rx="1"/><rect x="9.4" y="2.8" width="3" height="10.4" rx="1"/></svg>',
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor"><path d="M4.6 3v10l8-5z"/></svg>',
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor"><path d="M2.2 3.4v9.2l5.6-4.6zM8.4 3.4v9.2l5.6-4.6z"/></svg>',
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor"><path d="M0.9 3.8v8.4l4.4-4.2zM5.8 3.8v8.4l4.4-4.2zM10.7 3.8v8.4l4.4-4.2z"/></svg>',
];
const SPEED_NAMES: readonly string[] = ['Pause', 'Vitesse 1×', 'Vitesse 3×', 'Vitesse 8×'];

/** Glyphes d'action — clés posées dans `icon` (src/sim/objects.ts). */
const GLYPH_ATTRS =
  'viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
const GLYPHS: Record<string, string> = {
  repas: `<svg ${GLYPH_ATTRS}><circle cx="8" cy="8" r="5.4"/><circle cx="8" cy="8" r="2.7"/></svg>`,
  encas: `<svg ${GLYPH_ATTRS}><path d="M2.6 12.6h10.8L8 3.4z"/><path d="M4.9 9.6h6.2"/></svg>`,
  lit: `<svg ${GLYPH_ATTRS}><path d="M2.6 12.6V5.6M2.6 9.8h10.8v2.8M13.4 9.8v2.8M4.2 9.8V8h3v1.8"/></svg>`,
  douche: `<svg ${GLYPH_ATTRS}><path d="M8 2.4v1.8M4.6 7.6Q8 3.4 11.4 7.6M4.6 7.6h6.8M6.2 9.8v1.5M8 10.2v1.8M9.8 9.8v1.5"/></svg>`,
  wc: `<svg ${GLYPH_ATTRS}><path d="M8 2.8c2.7 3.4 4.1 5.6 4.1 7.4a4.1 4.1 0 0 1-8.2 0c0-1.8 1.4-4 4.1-7.4z"/></svg>`,
  tv: `<svg ${GLYPH_ATTRS}><rect x="2.4" y="3.8" width="11.2" height="7.2" rx="1.2"/><path d="M6 13.4h4"/></svg>`,
  chaise: `<svg ${GLYPH_ATTRS}><path d="M4.6 3.6v9.2M4.6 8.6h6.8M11.4 8.6v4.2"/></svg>`,
  deplacement: `<svg ${GLYPH_ATTRS}><path d="M4.5 11.5 11.5 4.5M6.2 4.5h5.3v5.3"/></svg>`,
  eclair: `<svg ${GLYPH_ATTRS}><path d="M9.2 1.8 3.4 9h3.6L6.8 14.2 12.6 7H9z"/></svg>`,
  chat: `<svg ${GLYPH_ATTRS}><path d="M3 4.2h10v6.4H7.4L4.4 13v-2.4H3z"/></svg>`,
  plante: `<svg ${GLYPH_ATTRS}><path d="M8 14V8M8 8c0-3 2.2-5.2 5.4-5.2C13.4 5.8 11.2 8 8 8zM8 10.4c0-2.2-1.7-3.8-4.2-3.8C3.8 8.8 5.6 10.4 8 10.4z"/></svg>`,
};

/** Icône de chaque besoin (fiche : libellé + icône + barre). */
const NEED_ICON: Record<NeedKey, string> = {
  faim: 'repas',
  vessie: 'wc',
  energie: 'eclair',
  social: 'chat',
  divertissement: 'tv',
  hygiene: 'douche',
  confort: 'lit',
  environnement: 'plante',
};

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
  private readonly emotionEl: HTMLElement;
  private readonly moodDot: HTMLElement;
  private readonly traitsEl: HTMLElement;
  private readonly moodletsEl: HTMLElement;
  private readonly autoRow: HTMLButtonElement;
  private lastMoodSig = '';
  private readonly nameEl: HTMLElement;
  private readonly avatarEl: HTMLElement;
  private readonly grabEl: HTMLElement;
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

    const top = el('div', 'hud-top card');
    const clock = el('div', 'clock-card');
    this.clockIcon = el('span', 'clock-icon');
    this.clockIcon.innerHTML = SUN_SVG;
    const clockText = el('div', 'clock-text');
    this.dayEl = el('span', 'clock-day', 'Jour 1');
    this.timeEl = el('span', 'clock-time', '08:00');
    clockText.append(this.dayEl, this.timeEl);
    clock.append(this.clockIcon, clockText);

    const speeds = el('div', 'speed-controls');
    this.speedButtons = SPEED_SVG.map((svg, i) => {
      const b = document.createElement('button');
      b.className = 'speed-btn';
      b.type = 'button';
      b.innerHTML = svg;
      b.setAttribute('aria-label', SPEED_NAMES[i] ?? 'Vitesse');
      b.addEventListener('click', () => this.onSpeedChange?.(i as 0 | 1 | 2 | 3));
      speeds.append(b);
      return b;
    });
    top.append(clock, speeds);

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
    this.moodDot = el('span', 'mood-dot');
    this.emotionEl = el('span', 'mood-word', 'Bien');
    moodLine.append(this.moodDot, this.emotionEl);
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

    this.actionLine = el('div', 'action-strip');
    this.actionLine.hidden = true;
    // Fiche = besoins (avec icônes) ; la « barre latérale » d'actions de
    // Sims 4 = cercles empilés au-dessus du bouton cible (retour6z).
    const rail = el('div', 'action-rail');
    // Ligne « Autonomie » : réglage du joueur, tap = cycle des niveaux.
    this.autoRow = document.createElement('button');
    this.autoRow.type = 'button';
    this.autoRow.className = 'auto-row';
    this.autoRow.addEventListener('click', () => this.onAutonomyTap?.());
    simCard.append(this.grabEl, header, this.moodletsEl, needs, this.autoRow);
    bottom.append(simCard, rail);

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
    focusBtn.innerHTML = FOCUS_SVG;
    focusBtn.addEventListener('click', () => this.onCenterSim?.());
    // En bout de rangée basse : coin bas-droit, avec la fiche — jamais
    // dans le coin du temps (retour6v).
    rail.append(this.actionLine, focusBtn);

    root.append(top, bottom, this.debugEl, this.objectSheet);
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

    // Disposition Sims 4 (recherche IGN / forums) : l'action en cours porte un
    // anneau qui se remplit dans le sens horaire ; les actions en attente
    // forment une liste verticale sous elle.
    const queueKey = sim.queue
      .map((q) => ('move' in q ? `mv:${q.move.x}:${q.move.z}` : `${q.objectId}:${q.actionId}`))
      .join('|');
    const fullKey = `${key}|${queueKey}`;
    if (fullKey !== this.lastActionKey) {
      this.lastActionKey = fullKey;
      this.actionLine.innerHTML = '';
      const ref = sim.current ?? sim.pending;
      const walking = !ref && sim.path.length > 0;
      // Barre latérale type Sims 4 : les cercles de la file AU-DESSUS,
      // l'action en cours juste au-dessus du bouton cible. Pas de boîte,
      // pas de texte permanent — le tap sur le cercle dit ce qui se fait.
      if (sim.queue.length > 0) {
        // Chaque pastille porte SA croix (comme le cercle en cours) :
        // tap glyphe = notification d'info, tap ✕ = retirer (retour7c).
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
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'current-cancel';
        cancel.setAttribute('aria-label', 'Annuler l’action');
        cancel.textContent = '✕';
        cancel.addEventListener('click', () => this.onCancelCurrent?.());
        unit.append(circle, cancel);
        this.actionLine.append(unit);
        this.currentActionText = text;
      } else {
        this.currentActionText = '';
      }
      this.actionLine.hidden = false;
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

  setStats(calls: number, triangles: number): void {
    // « v35 » = CACHE_VERSION de public/sw.js : affiché dans les captures
    // pour vérifier quelle version tourne VRAIMENT sur le téléphone.
    this.debugEl.textContent = `${calls} dc · ${Math.round(triangles / 1000)}k tris · v35`;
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
