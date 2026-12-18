/** HUD : horloge, vitesses, bloc bas (portrait + file en pastilles
 *  rondes),6 besoins en barres, émotion et feuille de liste.
 *  DOM pur — lecture de l'état uniquement (docs/03 §3).
 *  Mises à jour différées : on ne touche au DOM que si une valeur affichée
 *  change. Zéro emoji : glyphes vectoriels dessinés (identité du jeu,
 *  disposition inspirée des Sims 4 — voir docs/05 D18). */

import { formatTime } from '../sim/clock';
import { NEED_KEYS, barState, needState, type NeedKey } from '../sim/needs';
import type { GameState, LifeStage, SimState } from '../sim/state';
import { findObjectType, findPlaced } from '../sim/objects';
import { TRAITS, traitLabel } from '../sim/traits';
import { AUTONOMY_LABELS } from '../sim/autonomy';
import { GLYPHS, NEED_ICON } from './glyphs';
import { WISH_POINTS, type Wish } from '../sim/wishes';
import { EMOTION_COLORS, EMOTION_LABELS, faceSvg } from './emotionStyle';
import { CATEGORIES, SOCIAL_ACTIONS, actionDebloquee, categorieDebloquee } from '../sim/relations';
import { REWARDS, rewardOwned } from '../sim/rewards';
import type { Emotion } from '../sim/mood';

/** Clé de signature dédiée à la ligne d'indice (4b) dans lastNeeds. */
const HINT_SIG = '__indice';

/** Noms courts de la file (spéc étape4) — la table vit CÔTÉ HUD, jamais
 *  dans src/sim (libellés complets intacts côté moteur). */
const NOMS_COURTS: Record<string, string> = {
  'Se doucher': 'Douche',
  'Prendre un encas': 'Encas',
  'Aller aux toilettes': 'Toilettes',
  'Aller ici': 'Aller ici',
  'Faire une sieste': 'Sieste',
  'Regarder la télé': 'Télé',
};

/** Étapes de vie (F2,8 valeurs) pour le panneau Simology. */
const STAGE_LABELS: Record<LifeStage, string> = {
  bebe: 'Bébé',
  nourrisson: 'Nourrisson',
  bambin: 'Bambin',
  enfant: 'Enfant',
  ado: 'Ado',
  jeuneAdulte: 'Jeune adulte',
  adulte: 'Adulte',
  senior: 'Senior',
};

/** Catégories du panneau Simology, dans l'ordre du cahier §18 étape4. */
const SIMOLOGY_CATS = [
  ['emotionnel', 'Émotionnel'],
  ['loisir', 'Loisir'],
  ['modeDeVie', 'Mode de vie'],
  ['social', 'Social'],
] as const;
function courtLabel(label: string): string {
  return NOMS_COURTS[label] ?? label;
}

const NEED_LABELS: Record<NeedKey, string> = {
  faim: 'Faim',
  social: 'Social',
  vessie: 'Vessie',
  divertissement: 'Divertissement',
  hygiene: 'Hygiène',
  energie: 'Énergie',
};

/** Étape5 : les4 boutons de vitesse (cahier §18) — pause, ×1, ×2, ×3,
 *  à droite de l'heure, bouton actif surligné. */
const SPEED_LABELS: readonly string[] = ['Pause', '×1', '×2', '×3'];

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
  '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">' +
  '<circle cx="16" cy="16" r="13" fill="none" stroke="rgba(255,255,255,0.30)" stroke-width="3"/>' +
  `<circle class="ring-fill" cx="16" cy="16" r="13" fill="none" stroke="#3ecf8e" stroke-width="3" stroke-linecap="round" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}" transform="rotate(-90 16 16)"/>` +
  '</svg>';

export interface ActionChoice {
  id: string;
  label: string;
  durationMin: number;
  /** Clé de glyphe (GLYPHS) — jamais un emoji. */
  icon?: string | undefined;
}

/** Petite carte sociale ancrée au Sim (retour : la scène reste visible). */
export interface SocialCardOpts {
  /** Position écran (px) de la tête du Sim — ancre de la carte. */
  anchor: { x: number; y: number };
  target: { id: string; nom: string; emotion: Emotion };
  palier: string;
  rel: { amitie: number; romance: number };
  /** Delta du dernier geste — s'affiche en +/− sur les barres. */
  delta: { amitie: number; romance: number } | null;
  onPick: (actionId: string) => void;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly dayEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly clockIcon: HTMLElement;
  private speedBtns: HTMLButtonElement[] = [];
  private readonly emotionEl: HTMLElement;
  /** Étape6 · Foyer : un portrait par membre (visage + pastille d'humeur). */
  private famRow!: HTMLElement;
  private lastFamSig = '';
  private readonly autoRow: HTMLButtonElement;
  private readonly nameEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly grabEl: HTMLElement;
  private readonly needRows = new Map<NeedKey, HTMLElement>();
  private readonly needFills = new Map<NeedKey, HTMLElement>();
  private readonly actionLine: HTMLElement;
  private readonly objectSheet: HTMLElement;
  private readonly objectSheetName: HTMLElement;
  private readonly objectSheetList: HTMLElement;
  /** Dernier Sim focalisé : toute bascule rejoue le bloc Sim complet. */
  private lastFocus = '';
  private socialCard: HTMLElement | null = null;
  private socialBackdrop: HTMLElement | null = null;
  private socialOpts: SocialCardOpts | null = null;
  private socialTab = 'amical';
  /** Dernier point d'appui (voir garde du tap « nom »). */
  private lastPointer: { x: number; y: number } | null = null;
  /** Simology EXTERNE (cahier §18 étape4) : feuille hors du bloc. */
  private simologyCard: HTMLElement | null = null;
  private simologyBackdrop: HTMLElement | null = null;
  /** R2-2 · boutique de récompenses (feuille externe, comme Simology). */
  private boutiqueCard: HTMLElement | null = null;
  private boutiqueBackdrop: HTMLElement | null = null;
  private boutiqueSig = '';

  onSpeedChange: ((speed: 0 | 1 | 2 | 3) => void) | null = null;
  /** ✕ de la ligne : annule UNIQUEMENT l'action en cours — la file continue. */
  onCancelCurrent: (() => void) | null = null;
  /** Tap pastille / « +N » / conversation → ouvrir la FEUILLE de liste. */
  onFileTap: (() => void) | null = null;
  /** Changement d'état des panneaux (liste/anneaux) → caméra qui remonte. */
  onPanelChange: (() => void) | null = null;
  /** Tap sur la ligne « Autonomie » : cycle basse → moyenne → haute. */
  onAutonomyTap: (() => void) | null = null;
  /** R2-2 : achat demandé (GameApp applique `buyReward` + toast). */
  onBuyReward: ((rewardId: string) => void) | null = null;
  /** Libellé courant (liste des actions — plus de toasts, spec). */
  currentActionText = '';
  /** Nom court de l'action courante (colonne de la feuille de liste). */
  currentCourt = '';
  /** Dernier texte d'autonomie affiché (ligne du mode file). */
  private lastAutoTexte = 'Autonomie';
  private fileSheet: HTMLElement | null = null;
  private fileSheetSig = '';
  private simCardEl: HTMLElement | null = null;
  private dockBody: HTMLElement | null = null;
  private dockClip: HTMLElement | null = null;
  private zPortrait: HTMLElement | null = null;
  private zFile: HTMLElement | null = null;
  private grabSwiped = false;
  private currentGlyphHtml = '';
  /** Tap sur une pastille de file : retire cette seule action. */
  onRemoveQueued: ((objectId: string, actionId: string) => void) | null = null;
  /** Tap sur la ✕ d'un « Aller ici » : retire CE déplacement (x/z). */
  onRemoveQueuedMove: ((x: number, z: number) => void) | null = null;
  /** Retire UNE discussion en file (✕ de sa pastille). */
  onRemoveQueuedSocial: ((actionId: string, targetId: string) => void) | null = null;
  /** Met fin à la conversation en cours (✕ de la chip). */
  onCancelSocial: (() => void) | null = null;
  /** Portrait tapé : basculer le foyer sur l'autre Sim. */
  onSwitchSim: ((simId: string) => void) | null = null;
  /** Étape1 : tap sur un besoin → le Sim va le remplir (objet/sim proche). */
  onNeedTap: ((key: NeedKey) => void) | null = null;
  /** Étape2 : bouton « Passer » du détail → remplacement immédiat (croix TS4). */
  onPassWish: ((wishId: string) => void) | null = null;
  /** Appelé à chaque fermeture de la feuille d'actions (fermeture, tap, action lancée). */
  onSheetClose: (() => void) | null = null;
  /** Recentrage caméra sur le Sim (bouton cible). */
  onCenterSim: (() => void) | null = null;

  /** Dernier état vu — pour re-rendre au tap sur la pastille (et4d). */
  private lastState: GameState | null = null;
  /** Étape2 · rangée de souhaits : toujours visible, près du portrait. */
  private wishesStrip!: HTMLElement;
  private wishesTotalNum!: HTMLElement;
  private lastWishSig = '';
  /** Détail d'un souhait (feuille légère : libellé + « Passer »). */
  private wishDetailEl: HTMLElement | null = null;
  private wishDetailBackdrop: HTMLElement | null = null;
  /** Étape3 · panneau Aspirations minimal (points + bouton cadeau). */
  private aspirationCard: HTMLElement | null = null;
  private aspirationBackdrop: HTMLElement | null = null;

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

    // Dernier point d'appui : Chromium agrandit les zones de texte au
    // toucher (un appui sur l'humeur déclenche le nom). On compare le
    // point RÉEL à la boîte du nom avant d'ouvrir Simology.
    document.addEventListener(
      'pointerdown',
      (e) => {
        this.lastPointer = { x: e.clientX, y: e.clientY };
      },
      true,
    );
    // La carte sociale doit rester DANS l'écran : re-clamp à chaque
    // redimensionnement (barre d'adresse qui rétrécit, rotation…).
    window.addEventListener('resize', () => this.clampSocialCard());

    const top = el('div', 'hud-top');
    // Étape5 : l'horloge n'est plus un bouton cyclique — à droite de
    // l'heure,4 boutons (Pause, ×1, ×2, ×3) ; le tap vise setSpeed.
    const clock = el('div', 'clock-card card');
    this.clockIcon = el('span', 'clock-icon');
    this.clockIcon.innerHTML = SUN_SVG;
    const clockText = el('div', 'clock-text');
    this.dayEl = el('span', 'clock-day', 'Jour 1');
    this.timeEl = el('span', 'clock-time', '08:00');
    clockText.append(this.dayEl, this.timeEl);
    const speedGroup = el('div', 'speed-group');
    speedGroup.setAttribute('role', 'group');
    speedGroup.setAttribute('aria-label', 'Vitesse du jeu');
    this.speedBtns = SPEED_LABELS.map((lab, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'speed-btn';
      b.textContent = lab;
      b.setAttribute('aria-label', i === 0 ? 'Pause' : `Vitesse ${i}`);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => this.onSpeedChange?.(i as 0 | 1 | 2 | 3));
      return b;
    });
    speedGroup.append(...this.speedBtns);
    clock.append(this.clockIcon, clockText, speedGroup);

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
    this.simCardEl = simCard;
    // Poignée (40×4, spéc) : prend la couleur du besoin le plus bas.
    // Tap = dérouler/rouler les besoins ; glissement bas = fermer ;
    // glissement haut = ouvrir les besoins.
    this.grabEl = el('div', 'sim-grab');
    this.grabEl.setAttribute('role', 'button');
    this.grabEl.setAttribute('aria-label', 'Ouvrir ou fermer les besoins');
    this.grabEl.setAttribute('aria-expanded', 'false');
    this.grabEl.addEventListener('click', () => {
      if (this.grabSwiped) {
        this.grabSwiped = false;
        return;
      }
      this.toggleMode('besoins');
    });
    let swipeY: number | null = null;
    this.grabEl.addEventListener('pointerdown', (e) => {
      swipeY = e.clientY;
      // Capture explicite : sans elle, un glissement souris quitte la
      // poignée (4 px) et les pointermove ne lui arrivent plus (le doigt
      // a une capture implicite, la souris non).
      try {
        this.grabEl.setPointerCapture(e.pointerId);
      } catch {
        /* capture indisponible : le glissement reste utilisable au doigt */
      }
    });
    this.grabEl.addEventListener('pointermove', (e) => {
      if (swipeY === null) return;
      const dy = e.clientY - swipeY;
      if (dy > 40) {
        swipeY = null;
        this.grabSwiped = true;
        this.collapseCard();
      } else if (dy < -40) {
        swipeY = null;
        this.grabSwiped = true;
        this.openMode('besoins');
      }
    });
    this.grabEl.addEventListener('pointerup', () => (swipeY = null));
    this.grabEl.addEventListener('pointercancel', () => (swipeY = null));

    // Corps déroulable (spéc) : grille 0fr → 1fr,250 ms. Le contenu vit
    // dans .dock-clip (overflow caché) ; la rangée fixe est en dessous.
    const dockBody = el('div', 'dock-body');
    this.dockBody = dockBody;
    const dockClip = el('div', 'dock-clip');
    this.dockClip = dockClip;
    dockBody.append(dockClip);

    // Besoins en BARRES libellées (étape1, cahier §2) : 2 colonnes × 3 lignes,
    // tap = le Sim va remplir ce besoin (onNeedTap).
    const needsWrap = el('div', 'needs-wrap');
    const needs = el('div', 'needs');
    for (const key of NEED_KEYS) {
      const row = el('div', 'need-row');
      row.dataset.state = 'vert';
      row.setAttribute('role', 'button');
      row.setAttribute('aria-label', NEED_LABELS[key]);
      const head = el('div', 'need-head');
      const glyph = el('span', 'need-glyph');
      glyph.innerHTML = GLYPHS[NEED_ICON[key]] ?? '';
      const label = el('span', 'need-label', NEED_LABELS[key]);
      head.append(glyph, label);
      const bar = el('div', 'need-bar');
      const fill = el('div', 'need-bar-fill');
      fill.style.width = '0%';
      bar.append(fill);
      row.append(head, bar);
      // Tap = « le Sim va le remplir » (étape1) : GameApp l'envoie vers
      // l'objet (ou le Sim) le plus proche qui comble ce besoin.
      row.addEventListener('click', () => this.onNeedTap?.(key));
      needs.append(row);
      this.needRows.set(key, row);
      this.needFills.set(key, fill);
    }
    // Le mode besoins = UNIQUEMENT les 6 barres (les souhaits vivent dans
    // leur rangée, la file dans sa zone).
    needsWrap.append(needs);

    // Rangée fixe du bas (spéc) : [zone portrait flex1 | filet blanc14 %
    // | zone file ~136 px]. Les taps des zones basculent les vues.
    const blockRow = el('div', 'block-row');
    const zPortrait = el('div', 'z-portrait');
    zPortrait.setAttribute('role', 'button');
    zPortrait.setAttribute('aria-expanded', 'false');
    this.zPortrait = zPortrait;
    const zFile = el('div', 'z-file');
    zFile.setAttribute('role', 'button');
    zFile.setAttribute('aria-expanded', 'false');
    this.zFile = zFile;
    zPortrait.addEventListener('click', () => this.toggleMode('besoins'));
    // Zone file : tap dans le vide = ouvrir la liste, ou refermer si la
    // zone est déjà active (spéc étape5). Un tap venu des pastilles/+N
    // (bulle) ouvre TOUJOURS — jamais il ne referme ce qu'il vient d'ouvrir.
    zFile.addEventListener('click', (e) => {
      const dansStrip = !!(e.target as HTMLElement).closest('.action-strip');
      const c = this.simCardEl;
      const meme = c?.classList.contains('expanded') && c?.classList.contains('mode-file');
      if (dansStrip) this.showFileSheet();
      else if (meme) this.collapseCard();
      else this.showFileSheet();
    });

    // Étape6 · Foyer (cahier §18) : un portrait par membre (visage +
    // pastille d'humeur) à côté du Sim actif — tap = changer de Sim.
    // Le compteur « N » (badge «2 ») a été supprimé. Les portraits sont
    // (re)construits dans update() quand membres/focus/humeurs changent.
    this.famRow = el('div', 'fam-row');

    // Nom + humeur + indice = 3 lignes ellipsis (spéc étape 3).
    const titleBlock = el('div', 'sim-title');
    this.nameEl = el('span', 'sim-name', 'Sim');
    this.nameEl.setAttribute('role', 'button');
    this.nameEl.setAttribute('aria-label', 'Ouvrir Simology');
    const moodLine = el('div', 'mood-line');
    this.emotionEl = el('span', 'mood-word', 'Bien');
    moodLine.append(this.emotionEl);
    // Nom « Léa › » = panneau Simology EXTERNE (cahier §18 étape4) : feuille
    // indépendante au-dessus du bloc (jamais de mode interne).
    this.nameEl.addEventListener('click', (e) => {
      // Garde tactile : si l'appui RÉEL était hors de la boîte du nom
      // (agrandissement de zone de texte par Chromium), on laisse faire
      // la bulle → la zone portrait ouvre les besoins.
      const p = this.lastPointer;
      if (p) {
        const hit = document.elementFromPoint(p.x, p.y);
        if (hit && !hit.closest('.sim-name')) return;
      }
      e.stopPropagation();
      this.showSimology();
    });
    titleBlock.append(this.nameEl, moodLine);
    // Indice replié (4b) : 3e ligne du bloc.
    this.hintEl = el('div', 'sim-hint', 'Tout va bien');
    titleBlock.append(this.hintEl);
    // Étape2 : la puce ★ du mode « souhaits » a disparu avec le mode —
    // les points vivent dans la rangée de souhaits ( juste en dessous ).
    zPortrait.append(this.famRow, titleBlock);

    // Zone file = la file d'attente (la ligne d'action y vit ; le contenu
    // est réécrit en étape 4).
    this.actionLine = el('div', 'action-strip');
    this.actionLine.hidden = true;
    zFile.append(this.actionLine);
    // Ligne « Autonomie » : détachée du bloc (spéc étape 3) — elle sera
    // réutilisée en dernière ligne du mode file (étape 5). Le nœud reste
    // en vie (update() y écrit son texte).
    this.autoRow = document.createElement('button');
    this.autoRow.type = 'button';
    this.autoRow.className = 'auto-row';
    this.autoRow.addEventListener('click', () => this.onAutonomyTap?.());

    blockRow.append(zPortrait, zFile);
    dockClip.append(needsWrap);
    // Rangée de souhaits (étape2, cahier §2) : toujours visible, près du
    // portrait — total ★ (l'étape3 y branchera le panneau Aspirations) puis
    // les3 souhaits (icône + texte court + « +25 »). Tap = détail + « Passer »
    // (la croix rouge des whims TS4 : remplacement immédiat, gratuit).
    const wishesStrip = el('div', 'wishes-strip');
    this.wishesStrip = wishesStrip;
    const total = el('div', 'wishes-total');
    total.setAttribute('role', 'button');
    total.setAttribute('aria-label', 'Ouvrir les aspirations');
    total.addEventListener('click', () => this.showAspirations());
    const totalGlyph = el('span', 'wishes-total-glyph');
    totalGlyph.innerHTML = GLYPHS.etoile ?? '';
    this.wishesTotalNum = el('b', '', '0');
    total.append(totalGlyph, this.wishesTotalNum);
    wishesStrip.append(total);
    simCard.append(this.grabEl, dockBody, wishesStrip, blockRow);
    bottom.append(simCard);
    // Spéc étapes — haut : UNIQUEMENT horloge + recentrage (déjà conforme
    // depuis v60 : plus rien à gauche de l'horloge, ni à droite).
    top.append(right);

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
    // Bascule de Sim focalisé : toutes les signatures du bloc Sim repartent.
    if (state.focus !== this.lastFocus) {
      this.lastFocus = state.focus;
      this.lastActionKey = '';
      this.lastInitial = '';
      this.lastEmotion = '';
      this.lastNeeds.clear();
      this.lastGrabState = '';
    }
    const sim = state.sims.find((s) => s.id === state.focus) ?? state.sims[0];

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
      // Bouton actif surligné (cahier §18 étape5).
      for (const [i, b] of this.speedBtns.entries()) {
        const on = i === state.speed;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
    }
    if (!sim) return;

    const initial = sim.nom.charAt(0).toUpperCase();
    if (initial !== this.lastInitial) {
      this.lastInitial = initial;
      // Nom + chevron « › » discret (--text-dim) — tap = Simology.
      this.nameEl.innerHTML = `${sim.nom} <span class="name-chev">›</span>`;
    }
    if (sim.emotion !== this.lastEmotion) {
      this.lastEmotion = sim.emotion;
      const color = EMOTION_COLORS[sim.emotion];
      this.emotionEl.textContent = EMOTION_LABELS[sim.emotion];
      this.emotionEl.style.color = color;
    }
    // Étape6 · Foyer : portraits des membres (visage + pastille d'humeur).
    const foyer = state.households.find((h) => h.id === state.playerHouseholdId);
    const memberIds = foyer && foyer.membres.length > 0 ? foyer.membres : state.sims.map((x) => x.id);
    const membres = memberIds
      .map((id) => state.sims.find((x) => x.id === id))
      .filter((x): x is NonNullable<typeof x> => !!x);
    const famSig = `${memberIds.join(',')}|${state.focus}|${membres.map((x) => `${x.id}:${x.emotion}`).join(',')}`;
    if (famSig !== this.lastFamSig) {
      this.lastFamSig = famSig;
      this.famRow.innerHTML = '';
      for (const m of membres) {
        const b = document.createElement('button');
        b.type = 'button';
        const actif = m.id === state.focus;
        b.className = actif ? 'fam-portrait active' : 'fam-portrait';
        b.setAttribute('aria-label', actif ? `Sim actif : ${m.nom}` : `Suivre ${m.nom}`);
        b.setAttribute('aria-pressed', String(actif));
        const f = el('span', 'fam-face');
        f.innerHTML = faceSvg(m.emotion);
        f.style.setProperty('--face-color', EMOTION_COLORS[m.emotion]);
        const dot = el('span', 'fam-dot');
        dot.style.background = EMOTION_COLORS[m.emotion];
        dot.setAttribute('aria-hidden', 'true');
        b.append(f, dot);
        b.addEventListener('click', (e) => {
          e.stopPropagation(); // le tap de la zone ne doit pas basculer la vue
          if (!actif) this.onSwitchSim?.(m.id);
        });
        this.famRow.append(b);
      }
    }
    // Les traits ne vivent plus dans la carte (spéc étape3) : la fiche
    // Simology externe (tap sur le nom) la construit à la demande.
    const autoTexte = `Autonomie · ${AUTONOMY_LABELS[state.autonomyLevel]}`;
    this.lastAutoTexte = autoTexte;
    if (this.autoRow.textContent !== autoTexte) this.autoRow.textContent = autoTexte;
    let worst = 100;
    let worstKey: NeedKey = 'faim';
    for (const key of NEED_KEYS) {
      const v = sim.besoins[key];
      if (v < worst) {
        worst = v;
        worstKey = key;
      }
      const st = barState(v);
      // Signature valeur+état : la barre ET sa couleur (4 bandes) ne
      // bougent que si la signature change (remplissage = largeur).
      const sig = `${Math.round(v)}|${st}`;
      if (this.lastNeeds.get(key) !== sig) {
        this.lastNeeds.set(key, sig);
        const fill = this.needFills.get(key)!;
        const row = this.needRows.get(key)!;
        fill.style.width = `${v.toFixed(1)}%`;
        if (row.dataset.state !== st) row.dataset.state = st;
        row.setAttribute('aria-label', `${NEED_LABELS[key]} · ${Math.round(v)} %`);
      }
    }
    // Indice replié (4b) — sa signature vit dans lastNeeds (clé dédiée).
    const hintState = needState(worst);
    const hint =
      worst < 15
        ? `${NEED_LABELS[worstKey]} · urgent`
        : worst < 35
          ? `${NEED_LABELS[worstKey]} · bientôt`
          : 'Tout va bien';
    const hintSig = `${hint}|${hintState}`;
    if (this.lastNeeds.get(HINT_SIG as NeedKey) !== hintSig) {
      this.lastNeeds.set(HINT_SIG as NeedKey, hintSig);
      this.hintEl.textContent = hint;
      this.hintEl.dataset.state = hintState;
    }
    // Poignée = alerte besoin (indicateur TS4-style fiche repliée).
    const grabState = needState(worst);
    if (grabState !== this.lastGrabState) {
      this.lastGrabState = grabState;
      this.grabEl.dataset.state = grabState;
    }

    // R2 · Souhaits : signature complète (points + ids/libellés) dans le
    // cache d'update — rafraîchit le chip de points ET le mode dédié.
    const wishSig = `${sim.satisfaction}|${sim.wishes.map((w) => `${w.id}:${w.label}`).join('|')}`;
    if (wishSig !== this.lastWishSig) {
      this.lastWishSig = wishSig;
      this.wishesTotalNum.textContent = String(sim.satisfaction);
      for (const n of [...this.wishesStrip.querySelectorAll('.wish-chip')]) n.remove();
      for (const w of sim.wishes) {
        const chip = el('div', 'wish-chip');
        chip.setAttribute('role', 'button');
        chip.setAttribute('aria-label', `Souhait : ${w.label} · +${WISH_POINTS} points`);
        const g = el('span', 'wish-chip-glyph');
        g.innerHTML = GLYPHS[w.icon] ?? '';
        // Replié : pastille égale = icône + points (aucun texte tronqué) ;
        // le texte complet vit dans la fiche détail (tap).
        chip.append(g, el('span', 'wish-chip-pts', `+${WISH_POINTS}`));
        chip.addEventListener('click', () => this.showWishDetail(w));
        this.wishesStrip.append(chip);
      }
    }

    // R2-2 · boutique ouverte : rebuild SEULEMENT si la signature change
    // (points, traits ou objets bougés — même pattern que la feuille file).
    if (this.boutiqueCard && this.sigBoutique() !== this.boutiqueSig) {
      this.renderBoutique();
    }

    this.renderActionLine(state);
    // Anneaux de progression (pastille courante +1re ligne de la liste) :
    // rafraîchis à chaque frame — la signature ne couvre pas le reste.
    const refNow = sim.current;
    const socialRing =
      !refNow && !sim.pending && sim.path.length === 0 && sim.social && sim.social.total > 0;
    const prog = refNow
      ? 1 - refNow.remaining / refNow.total
      : socialRing
        ? 1 - sim.social!.remaining / sim.social!.total
        : null;
    if (prog !== null) {
      const fills = this.actionLine.querySelectorAll('.ring-fill');
      const sheetFills = this.fileSheet?.querySelectorAll('.ring-fill');
      for (const f of fills) (f as SVGElement).style.strokeDashoffset = String(RING_C * (1 - prog));
      if (sheetFills) {
        for (const f of sheetFills) {
          (f as SVGElement).style.strokeDashoffset = String(RING_C * (1 - prog));
        }
      }
    }
    // Feuille ouverte : rebuild SEULEMENT si le contenu a changé.
    if (this.fileSheet && this.sigFeuille() !== this.fileSheetSig) this.showFileSheet();
  }

  // ------------------------------------------------------- ligne d'action

  /** Zone file du bloc (spéc étape4) : pastilles rondes —1re = action en
   *  cours (anneau de progression, nom court en11 px dessous), suivantes
   *  = les2 prochaines (30 px), la3e devient « +N » au-delà de3. Sans
   *  action : « {Nom} décide » en13 px. Aucun ✕ ici (retrait = liste).
   *  Signature = clé complète : rebuild seulement si changement. */
  private renderActionLine(state: GameState): void {
    const sim = state.sims.find((s) => s.id === state.focus) ?? state.sims[0];
    if (!sim) {
      this.actionLine.hidden = true;
      return;
    }
    this.actionLine.hidden = false;

    type Item = { glyph: string; titre: string; court: string; ring: number | null; kind: string };
    const items: Item[] = [];

    // —1re pastille : l'action en cours (objet en cours → en route →
    // déplacement → conversation). L'anneau ne porte que s'il existe.
    const ref = sim.current ?? sim.pending;
    const walking = !ref && sim.path.length > 0;
    if (ref) {
      const placed = findPlaced(state.objects, ref.objectId);
      const type = placed ? findObjectType(placed.typeId) : null;
      const action = type?.actions.find((a) => a.id === ref.actionId);
      const g = action?.icon ? GLYPHS[action.icon] : undefined;
      const enCours = !!sim.current;
      items.push({
        glyph: g ?? GLYPHS.deplacement ?? '',
        titre: enCours
          ? `${type?.label ?? 'Action'} — ${action?.label ?? ref.actionId}`
          : `${type?.label ?? 'Action'} — en route`,
        court: courtLabel(action?.label ?? type?.label ?? 'Action'),
        ring: enCours && sim.current ? 1 - sim.current.remaining / sim.current.total : null,
        kind: 'obj',
      });
      this.currentActionText = items[0]!.titre;
      this.currentCourt = items[0]!.court;
      this.currentGlyphHtml = items[0]!.glyph;
    } else if (walking) {
      items.push({
        glyph: GLYPHS.deplacement ?? '',
        titre: 'Aller ici',
        court: 'Aller ici',
        ring: null,
        kind: 'walk',
      });
      this.currentActionText = 'Aller ici';
      this.currentCourt = 'Aller ici';
      this.currentGlyphHtml = items[0]!.glyph;
    } else if (sim.social) {
      const act = SOCIAL_ACTIONS.find((a) => a.id === sim.social!.actionId);
      const autre = state.sims.find((s) => s.id === sim.social!.autreId);
      const titre = `${act?.label ?? 'Discuter'}${autre ? ` · ${autre.nom}` : ''}`;
      items.push({
        glyph: GLYPHS[act?.icon ?? 'chat'] ?? '',
        titre,
        court: titre,
        ring: sim.social.total > 0 ? 1 - sim.social.remaining / sim.social.total : null,
        kind: 'soc',
      });
      this.currentActionText = '';
      this.currentCourt = '';
      this.currentGlyphHtml = items[0]!.glyph;
    } else {
      this.currentActionText = '';
      this.currentCourt = '';
      this.currentGlyphHtml = '';
    }

    // — file : les prochaines actions (noms courts : spec étape4).
    for (const d of this.queueDescs(state)) {
      items.push({ glyph: d.glyph, titre: d.titre, court: d.court, ring: null, kind: 'queue' });
    }

    // — clé de signature (spéc : les toasts « en cours » ont disparu ;
    // cette clé couvre toute la zone = zéro rebuild inutile).
    const queueKey = sim.queue
      .map((q) =>
        'move' in q
          ? `mv:${q.move.x}:${q.move.z}`
          : 'social' in q
            ? `so:${q.social.actionId}:${q.social.targetId}`
            : `${q.objectId}:${q.actionId}`,
      )
      .join('|');
    const soc = sim.social ? `${sim.social.actionId}:${sim.social.autreId}` : '';
    const fullKey = `${items.length}|${queueKey}|soc:${soc}|a${state.autonomyLevel}`;
    if (fullKey === this.lastActionKey && this.actionLine.childElementCount > 0) return;
    this.lastActionKey = fullKey;
    this.actionLine.innerHTML = '';

    if (items.length === 0) {
      // Rien à faire : « {Nom} décide » (spéc étape4).
      this.actionLine.append(el('span', 'qz-idle', `${sim.nom} décide`));
      return;
    }

    const pill = (item: Item, cur: boolean): HTMLElement => {
      const wrap = el('div', cur ? 'qz-cur' : 'qz-next');
      wrap.dataset.kind = item.kind;
      const b = el('div', 'qz-pill');
      if (item.ring !== null) {
        const ring = el('span', 'p-ring');
        ring.innerHTML = RING_SVG;
        const fill = ring.querySelector<SVGElement>('.ring-fill');
        if (fill) fill.style.strokeDashoffset = String(RING_C * (1 - item.ring));
        b.append(ring);
      }
      const g = el('span', 'p-glyph');
      g.innerHTML = item.glyph;
      b.append(g);
      wrap.append(b);
      // Replié : AUCUN libellé sous les pastilles (spéc mobile) — les noms
      // vivent dans la liste dépliée (feuille file).
      return wrap;
    };

    // Replié : action en cours (36 px, anneau) + jusqu'à deux pastilles de
    // 28 px + « +N » si besoin — la zone file reste ≤ 92 px de large.
    const total = items.length;
    this.actionLine.append(pill(items[0]!, true));
    if (total >= 2) this.actionLine.append(pill(items[1]!, false));
    if (total >= 3) this.actionLine.append(pill(items[2]!, false));
    if (total > 3) {
      const more = el('span', 'q-more', `+${total - 3}`);
      more.setAttribute('role', 'button');
      more.setAttribute('aria-label', `Ouvrir la liste des actions (${total - 3} en file)`);
      more.addEventListener('click', () => this.onFileTap?.());
      this.actionLine.append(more);
    }

    // Le « +N » est en badge ABSOLU (CSS) : toujours visible, sans
    // rognage de pastilles — la zone file reste ≤ 92 px de large.
  }

  // ------------------------------------------- feuille de liste (file)

  /** Feuille pleine largeur en bas (mockup) : TOUTES les actions avec
   * ✕ grise par ligne, ligne « en cours » en vert, poignée = glisser
   * vers le bas pour fermer. Jamais d'auto-fermeture (retour). */
  showFileSheet(): void {
    const st = this.lastState;
    if (!this.dockClip) return;
    // Rebuild sur place : pas de collapse intermédiaire (la caméra ne
    // doit pas redescendre/remonter à chaque refresh de contenu).
    this.fileSheet?.remove();
    this.fileSheet = null;
    if (!st) return;
    const sim = st.sims.find((s) => s.id === st.focus) ?? st.sims[0];
    if (!sim) return;
    const lignes: { titre: string; glyph: string; enCours: boolean; onX: () => void }[] = [];
    // Conversation ACTIVE (ni sim.current ni la file) : sa propre ligne,
    // ✕ = cancelSocial.
    if (sim.social) {
      const act = SOCIAL_ACTIONS.find((a) => a.id === sim.social!.actionId);
      const autre = st.sims.find((x) => x.id === sim.social!.autreId);
      lignes.push({
        titre: `${act?.label ?? 'Discuter'}${autre ? ` · ${autre.nom}` : ''}`,
        glyph: GLYPHS[act?.icon ?? 'chat'] ?? '',
        enCours: !this.currentActionText,
        onX: () => this.onCancelSocial?.(),
      });
    }
    if (this.currentActionText) {
      lignes.push({
        // Nom court en colonne (spéc étape4/5).
        titre: this.currentCourt || this.currentActionText,
        glyph: this.currentGlyphHtml,
        enCours: true,
        onX: () => this.onCancelCurrent?.(),
      });
    }
    const descs = this.queueDescs(st);
    for (const d of descs) lignes.push({ titre: d.court, glyph: d.glyph, enCours: false, onX: d.onX });

    const host = this.dockClip;
    const sheet = el('div', 'file-sheet');
    let firstRingDone = false;
    for (const l of lignes) {
      const row = el('div', 'fs-ligne');
      const disc = el('span', 'fs-disc');
      disc.innerHTML = l.glyph;
      //1re ligne « en cours » = anneau de progression (spéc étape5).
      if (l.enCours && !firstRingDone) {
        firstRingDone = true;
        const ring = el('span', 'p-ring');
        ring.innerHTML = RING_SVG;
        const refNow = sim.current;
        const socialRing = !refNow && !sim.pending && sim.path.length === 0 && sim.social;
        const prog = refNow
          ? 1 - refNow.remaining / refNow.total
          : socialRing
            ? 1 - sim.social!.remaining / sim.social!.total
            : null;
        if (prog !== null) {
          const fill = ring.querySelector<SVGElement>('.ring-fill');
          if (fill) fill.style.strokeDashoffset = String(RING_C * (1 - prog));
        }
        disc.append(ring);
      }
      row.append(disc);
      row.append(el('span', 'fs-lib', l.titre));
      if (l.enCours) row.append(el('span', 'fs-cours', 'en cours'));
      const xb = document.createElement('button');
      xb.type = 'button';
      xb.className = 'fs-x';
      xb.textContent = '✕';
      xb.setAttribute('aria-label', `Retirer : ${l.titre}`);
      xb.addEventListener('click', () => {
        l.onX();
        this.showFileSheet(); // rebuild avec l'état frais
      });
      row.append(xb);
      sheet.append(row);
    }
    // Dernière ligne du mode file = « Autonomie · niveau » (spéc
    // étape5) : tap = cycle basse → moyenne → haute, directement.
    sheet.append(this.autoRow);
    host.append(sheet);
    this.fileSheet = sheet;
    this.fileSheetSig = this.sigFeuille();
    this.openMode('file');
  }

  /** Signature du contenu de la feuille — rebuild UNIQUEMENT si changé
   * (update() tourne à chaque frame : reconstruire à vide détachait
   * les ✕ en permanence et le tap devenu impossible). */
  private sigFeuille(): string {
    const st = this.lastState;
    if (!st) return '';
    return `${this.currentActionText}|${this.queueDescs(st)
      .map((d) => d.titre)
      .join('|')}`;
  }

  hideFileSheet(): void {
    const etait = !!this.fileSheet;
    this.fileSheet?.remove();
    this.fileSheet = null;
    if (etait) this.collapseCard();
  }

  /** Descs (titre complet / nom court / glyphe / retrait) de TOUTE la
   *  file — zone repliée + feuille de liste (noms courts : spec étape4). */
  private queueDescs(st: GameState): {
    titre: string;
    court: string;
    glyph: string;
    onX: () => void;
  }[] {
    const sim = st.sims.find((s) => s.id === st.focus) ?? st.sims[0];
    const out: { titre: string; court: string; glyph: string; onX: () => void }[] = [];
    if (!sim) return out;
    for (const q of sim.queue) {
      if ('move' in q) {
        out.push({
          titre: 'Aller ici',
          court: 'Aller ici',
          glyph: GLYPHS.deplacement ?? '',
          onX: () => this.onRemoveQueuedMove?.(q.move.x, q.move.z),
        });
      } else if ('social' in q) {
        const action = SOCIAL_ACTIONS.find((a) => a.id === q.social.actionId);
        const cible = st.sims.find((s) => s.id === q.social.targetId);
        const titre = `${action?.label ?? 'Discuter'}${cible ? ` · ${cible.nom}` : ''}`;
        out.push({
          titre,
          court: titre, // la discussion garde sa cible même en nom court
          glyph: GLYPHS[action?.icon ?? 'chat'] ?? '',
          onX: () => this.onRemoveQueuedSocial?.(q.social.actionId, q.social.targetId),
        });
      } else {
        const placed = findPlaced(st.objects, q.objectId);
        const type = placed ? findObjectType(placed.typeId) : null;
        const action = type?.actions.find((a) => a.id === q.actionId);
        const g = action?.icon ? GLYPHS[action.icon] : undefined;
        if (!action || !g) continue;
        out.push({
          titre: `${type?.label ?? ''} — ${action.label}`,
          court: courtLabel(action.label),
          glyph: g,
          onX: () => this.onRemoveQueued?.(q.objectId, q.actionId),
        });
      }
    }
    return out;
  }

  /** Mode du corps du dock : besoins (défaut) | file — le mode « souhaits »
   *  a été supprimé (étape2 : les souhaits vivent dans leur rangée). La fiche
   *  Simology est EXTERNE au bloc (cahier §18 étape4 — feuille dédiée). */
  private setMode(m: 'besoins' | 'file'): void {
    const c = this.simCardEl;
    if (!c) return;
    c.classList.remove('mode-besoins', 'mode-file');
    c.classList.add(`mode-${m}`);
    this.syncZones();
  }

  /** Ouvrir une vue du bloc (déroulé + zone active + caméra). */
  private openMode(m: 'besoins' | 'file'): void {
    const c = this.simCardEl;
    if (!c) return;
    this.hideSimology(); // vues exclusives : le bloc chasse Simology
    this.setMode(m);
    c.classList.add('expanded');
    this.syncZones();
    this.onPanelChange?.();
  }

  /** Tap sur une zone : ouvrir sa vue, ou la refermer si elle est déjà
   *  la vue active (spéc étape 5 — « tap sur zone active »). */
  private toggleMode(m: 'besoins' | 'file'): void {
    const c = this.simCardEl;
    if (!c) return;
    const active = c.classList.contains('expanded') && c.classList.contains(`mode-${m}`);
    if (active) this.collapseCard();
    else this.openMode(m);
  }

  /** Zones actives = fond blanc 8 % + aria-expanded (spéc étape 5). */
  private syncZones(): void {
    const c = this.simCardEl;
    if (!c) return;
    const open = c.classList.contains('expanded');
    const besoins = open && c.classList.contains('mode-besoins');
    const file = open && c.classList.contains('mode-file');
    this.zPortrait?.classList.toggle('active', besoins);
    this.zFile?.classList.toggle('active', file);
    this.zPortrait?.setAttribute('aria-expanded', String(besoins));
    this.zFile?.setAttribute('aria-expanded', String(file));
    this.grabEl?.setAttribute('aria-expanded', String(open));
  }

  /** Fermer le bloc (tap scène / glissement) + caméra qui redescend. */
  collapseCard(): void {
    const c = this.simCardEl;
    if (!c) return;
    const etait = c.classList.contains('expanded');
    this.fileSheet?.remove();
    this.fileSheet = null;
    c.classList.remove('expanded', 'mode-besoins', 'mode-file');
    this.syncZones();
    if (etait) this.onPanelChange?.();
  }

  // ------------------------------------------- Simology EXTERNE (étape4)

  /** Tap sur le nom → panneau Simology (cahier §18 étape4) : âge, traits
   *  groupés par catégorie (émotionnel, loisir, mode de vie, social),
   *  aspiration (vide). Feuille indépendante : si le bloc est déroulé, il
   *  se referme d'abord. Fermeture = tap à côté ou croix. */
  showSimology(): void {
    const st = this.lastState;
    if (!st) return;
    this.collapseCard();
    const host = this.objectSheet.parentElement ?? document.body;
    if (!this.simologyBackdrop) {
      this.simologyBackdrop = el('div', 'simology-backdrop');
      this.simologyBackdrop.addEventListener('click', (e) => {
        if (e.target === this.simologyBackdrop) this.hideSimology();
      });
      host.append(this.simologyBackdrop);
    }
    if (!this.simologyCard) {
      this.simologyCard = el('div', 'simology-card');
      host.append(this.simologyCard);
    }
    const sim = st.sims.find((s) => s.id === st.focus) ?? st.sims[0];
    if (!sim) return;
    const card = this.simologyCard;
    card.innerHTML = '';
    const head = el('div', 'sm-head');
    const face = el('span', 'sm-face');
    face.innerHTML = faceSvg(sim.emotion);
    face.style.setProperty('--face-color', EMOTION_COLORS[sim.emotion]);
    const idb = el('div', 'sm-id');
    idb.append(el('span', 'sm-nom', sim.nom));
    // Ligne2 : étape de vie (donnée F2) + humeur en couleur.
    const meta = el('span', 'sm-meta');
    meta.append(el('span', 'sm-stage', STAGE_LABELS[sim.lifeStage]));
    const mood = el('span', 'sm-mood', EMOTION_LABELS[sim.emotion]);
    mood.style.color = EMOTION_COLORS[sim.emotion];
    meta.append(el('span', '', ' · '), mood);
    idb.append(meta);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sm-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideSimology());
    head.append(face, idb, close);
    card.append(head);
    // Traits groupés par catégorie — la carte n'en porte plus (étape4).
    for (const [key, titre] of SIMOLOGY_CATS) {
      const ids = sim.traits.filter((t) => TRAITS[t]?.cat === key);
      if (ids.length === 0) continue;
      card.append(el('div', 'sm-cat', titre));
      const list = el('div', 'sm-traits');
      list.setAttribute('role', 'list');
      for (const t of ids) {
        list.append(el('div', 'sm-trait', traitLabel(t)));
      }
      card.append(list);
    }
    // Aspiration : emplacement prévu, vide pour l'instant (cahier : « aspiration (vide) »).
    const asp = el('div', 'sm-aspiration');
    asp.setAttribute('aria-label', 'Aspiration : vide');
    asp.append(el('span', 'sm-asp-label', 'Aspiration'), el('span', 'sm-asp-vide', 'vide'));
    card.append(asp);
  }

  hideSimology(): void {
    this.simologyCard?.remove();
    this.simologyBackdrop?.remove();
    this.simologyCard = null;
    this.simologyBackdrop = null;
  }

  // --------------------------------------- détail d'un souhait (étape2)

  /** Tap sur un souhait de la rangée : détail (libellé + points) + bouton
   *  « Passer » — remplacement immédiat et gratuit, comme la croix rouge
   *  des whims TS4. Fermeture : « Fermer » ou tap à côté. */
  showWishDetail(w: Wish): void {
    this.hideWishDetail();
    const host = this.objectSheet.parentElement ?? document.body;
    const backdrop = el('div', 'wish-detail-backdrop');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.hideWishDetail();
    });
    const card = el('div', 'wish-detail');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', `Souhait : ${w.label}`);
    const g = el('div', 'wish-detail-glyph');
    g.innerHTML = GLYPHS[w.icon] ?? '';
    const lab = el('div', 'wish-detail-label', w.label);
    const pts = el('div', 'wish-detail-pts', `Récompense · +${WISH_POINTS} points`);
    const actions = el('div', 'wish-detail-actions');
    const pass = document.createElement('button');
    pass.type = 'button';
    pass.className = 'wish-pass';
    pass.textContent = 'Passer';
    pass.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = w.id;
      this.hideWishDetail();
      this.onPassWish?.(id);
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'wish-close';
    close.textContent = 'Fermer';
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideWishDetail();
    });
    actions.append(pass, close);
    card.append(g, lab, pts, actions);
    backdrop.append(card);
    host.append(backdrop);
    this.wishDetailEl = card;
    this.wishDetailBackdrop = backdrop;
  }

  hideWishDetail(): void {
    this.wishDetailBackdrop?.remove();
    this.wishDetailEl?.remove();
    this.wishDetailBackdrop = null;
    this.wishDetailEl = null;
  }

  // ------------------------------------- aspirations (étape3, minimal)

  /** Tap sur le ★ total de la rangée : panneau Aspirations minimal —
   *  points totaux + bouton cadeau qui ouvre la boutique (TS4 : l'icône
   *  cadeau du panneau Aspiration ouvre le Rewards Store). */
  showAspirations(): void {
    const st = this.lastState;
    if (!st) return;
    this.collapseCard();
    this.hideBoutique();
    const host = this.objectSheet.parentElement ?? document.body;
    if (!this.aspirationBackdrop) {
      this.aspirationBackdrop = el('div', 'aspiration-backdrop');
      this.aspirationBackdrop.addEventListener('click', (e) => {
        if (e.target === this.aspirationBackdrop) this.hideAspirations();
      });
      host.append(this.aspirationBackdrop);
    }
    if (!this.aspirationCard) {
      this.aspirationCard = el('div', 'aspiration-card');
      host.append(this.aspirationCard);
    }
    const sim = st.sims.find((s) => s.id === st.focus) ?? st.sims[0];
    const card = this.aspirationCard;
    card.innerHTML = '';
    const head = el('div', 'asp-head');
    head.append(el('span', 'asp-title', 'Aspirations'));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'asp-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideAspirations());
    head.append(close);
    const ptsLine = el('div', 'asp-pts');
    const pg = el('span', 'pts-glyph');
    pg.innerHTML = GLYPHS.etoile ?? '';
    ptsLine.append(pg, el('b', '', String(sim?.satisfaction ?? 0)), el('span', '', ' points'));
    const gift = document.createElement('button');
    gift.type = 'button';
    gift.className = 'asp-gift';
    gift.textContent = 'Récompenses ›';
    gift.setAttribute('aria-label', 'Ouvrir la boutique de récompenses');
    gift.addEventListener('click', () => this.showBoutique());
    card.append(head, ptsLine, gift);
  }

  hideAspirations(): void {
    this.aspirationCard?.remove();
    this.aspirationBackdrop?.remove();
    this.aspirationCard = null;
    this.aspirationBackdrop = null;
  }

  // ------------------------------------------------- boutique (R2-2)

  /** Signature de la feuille boutique (points + traits du Sim). */
  private sigBoutique(): string {
    const st = this.lastState;
    if (!st) return '';
    const sim = st.sims.find((s) => s.id === st.focus) ?? st.sims[0];
    if (!sim) return '';
    return `${sim.satisfaction}|${sim.traits.join(',')}`;
  }

  /** Ouvrir la boutique : le bloc se referme d'abord (règle des feuilles
   *  externes), puis la feuille se pose au-dessus de la scène. */
  showBoutique(): void {
    const st = this.lastState;
    if (!st) return;
    this.collapseCard();
    this.hideAspirations(); // vues exclusives : la boutique chasse les aspirations
    const host = this.objectSheet.parentElement ?? document.body;
    if (!this.boutiqueBackdrop) {
      this.boutiqueBackdrop = el('div', 'shop-backdrop');
      this.boutiqueBackdrop.addEventListener('click', () => this.hideBoutique());
      host.append(this.boutiqueBackdrop);
    }
    if (!this.boutiqueCard) {
      this.boutiqueCard = el('div', 'shop-card');
      host.append(this.boutiqueCard);
    }
    this.renderBoutique();
  }

  hideBoutique(): void {
    this.boutiqueCard?.remove();
    this.boutiqueBackdrop?.remove();
    this.boutiqueCard = null;
    this.boutiqueBackdrop = null;
  }

  /** Contenu : en-tête (titre + points + ✕) + une ligne par récompense —
   *  acquise (« Acquis »), achetable (coût doré), ou trop chère (inactif). */
  private renderBoutique(): void {
    const st = this.lastState;
    const card = this.boutiqueCard;
    if (!st || !card) return;
    this.boutiqueSig = this.sigBoutique();
    const sim = st.sims.find((s) => s.id === st.focus) ?? st.sims[0];
    if (!sim) return;
    card.innerHTML = '';
    const head = el('div', 'sh-head');
    head.append(el('span', 'sh-title', 'Récompenses'));
    const pts = el('span', 'sh-pts');
    const g = el('span', 'pts-glyph');
    g.innerHTML = GLYPHS.etoile ?? '';
    pts.append(g, el('b', '', String(sim.satisfaction)));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sh-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideBoutique());
    head.append(pts, close);
    card.append(head);
    // Étape3 : DEUX catégories (cahier §2) — Potions puis Traits.
    const cats: { titre: string; kind: 'potion' | 'trait' }[] = [
      { titre: 'Potions', kind: 'potion' },
      { titre: 'Traits', kind: 'trait' },
    ];
    for (const cat of cats) {
      card.append(el('div', 'sh-cat', cat.titre));
      const list = el('div', 'sh-list');
      list.setAttribute('role', 'list');
      for (const r of REWARDS.filter((x) => x.kind === cat.kind)) {
        const owned = rewardOwned(r, sim.traits);
        const ok = !owned && sim.satisfaction >= r.cout;
        const row = el('div', 'sh-row');
        row.setAttribute('role', 'button');
        row.setAttribute('aria-disabled', String(!ok));
        row.setAttribute('aria-label', `${r.label} — ${r.desc} — ${owned ? 'acquis' : `${r.cout} points`}`);
        const gl = el('span', 'sh-glyph');
        gl.innerHTML = GLYPHS[r.icon] ?? '';
        const txt = el('div', 'sh-text');
        txt.append(el('span', 'sh-label', r.label), el('span', 'sh-desc', r.desc));
        const cost = el('span', 'sh-cost', owned ? 'Acquis' : `${r.cout} pts`);
        if (!owned && !ok) cost.classList.add('dim');
        row.append(gl, txt, cost);
        if (ok) row.addEventListener('click', () => this.onBuyReward?.(r.id));
        list.append(row);
      }
      card.append(list);
    }
  }

  isSimologyOpen(): boolean {
    return !!this.simologyCard;
  }

  isPanelOpen(): boolean {
    return !!this.simCardEl?.classList.contains('expanded');
  }

  /** Hauteur OUVERTE du bloc (px) — mesurée sur le contenu naturel du
   *  clip (scrollHeight, même à0fr) + rangée fixe + poignée/paddings.
   *  Sert au décalage caméra (spéc étape7 : ~la moitié de cette hauteur). */
  blockOpenHeight(): number {
    const clip = this.dockClip;
    const row = this.simCardEl?.querySelector('.block-row');
    if (!clip || !row) return 0;
    // Mesure du contenu ACTIF : .file-sheet (overflow:auto) s'écroule en
    // grille quand le clip est à0fr — son scrollHeight propre fait foi ;
    // max() couvre aussi la vue besoins (min-content non écroulable).
    const content = Math.max(
      clip.scrollHeight,
      this.fileSheet?.scrollHeight ?? 0,
      clip.querySelector('.needs-wrap')?.scrollHeight ?? 0,
    );
    return Math.round(content + row.getBoundingClientRect().height + 28);
  }

  /** Décalage caméra demandé (px) :0 replié, ~½ hauteur ouverte ouvert. */
  blockLift(): number {
    const c = this.simCardEl;
    if (!c?.classList.contains('expanded')) return 0;
    return Math.round(this.blockOpenHeight() / 2);
  }

  /** Tap sur la scène avec le bloc déroulé : fermer SEULEMENT (spéc
   *  étape5 — l'événement n'est jamais transmis : ni déplacement, ni
   *  ouverture d'objet). true = le tap a été consommé par la fermeture. */
  closeBlockIfOpen(): boolean {
    const c = this.simCardEl;
    if (c?.classList.contains('expanded')) {
      this.collapseCard();
      return true;
    }
    return false;
  }

  // ------------------------------------------------------- carte sociale (R1)

  /** Petite carte ancrée au Sim : visage, barres lisibles, onglets par
   *  famille,3 actions max — la scène reste visible autour. */
  showSocialCard(opts: SocialCardOpts): void {
    if (this.socialOpts?.target.id !== opts.target.id) this.socialTab = 'amical';
    this.socialOpts = opts;
    const host = this.objectSheet.parentElement ?? document.body;
    if (!this.socialBackdrop) {
      this.socialBackdrop = el('div', 'social-backdrop');
      this.socialBackdrop.addEventListener('click', () => this.hideSocialCard());
      host.append(this.socialBackdrop);
    }
    if (!this.socialCard) {
      this.socialCard = el('div', 'social-card');
      host.append(this.socialCard);
    }
    this.renderSocialCard();
  }

  /** Bulle au tap : palier requis d'un onglet ou d'une interaction
   *  verrouillé(e) — le cadenas seul ne dit pas encore le palier. */
  private scBubble(msg: string): void {
    const card = this.socialCard;
    if (!card) return;
    for (const b of [...card.querySelectorAll('.sc-bub')]) b.remove();
    const b = el('div', 'sc-bub', msg);
    card.append(b);
    window.setTimeout(() => b.remove(), 2200);
  }

  hideSocialCard(): void {
    this.socialOpts = null;
    this.socialCard?.remove();
    this.socialBackdrop?.remove();
    this.socialCard = null;
    this.socialBackdrop = null;
  }

  private renderSocialCard(): void {
    const o = this.socialOpts;
    const card = this.socialCard;
    if (!o || !card) return;
    card.innerHTML = '';
    // Onglet courant verrouillé (relation retombée) → retour à Amical.
    if (categorieDebloquee(this.socialTab as never, o.rel)) this.socialTab = 'amical';
    // Tête : visage de l'autre Sim (il réagit — émotion du moment) + palier.
    const head = el('div', 'sc-head');
    const face = el('span', 'sc-face');
    face.innerHTML = faceSvg(o.target.emotion);
    face.style.setProperty('--face-color', EMOTION_COLORS[o.target.emotion]);
    const idb = el('div', 'sc-id');
    idb.append(el('span', 'sc-nom', o.target.nom), el('span', 'sc-palier', o.palier));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sc-close';
    close.setAttribute('aria-label', 'Fermer');
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideSocialCard());
    head.append(face, idb, close);
    card.append(head);
    // Barres : zéro AU CENTRE — à0 la barre est vide (retour : plus de
    // « à moitié pleine »). Le +/− du dernier geste clignote à droite.
    const bars = el('div', 'rel-bars');
    const axes = [
      { label: 'Amitié', valeur: o.rel.amitie, axe: 'amitie' as const },
      { label: 'Romance', valeur: o.rel.romance, axe: 'romance' as const },
    ];
    for (const j of axes) {
      const row = el('div', 'rel-bar');
      row.append(el('span', 'rel-label', j.label));
      const track = el('div', 'rel-track');
      const fill = el('div', 'rel-fill');
      const pct = Math.abs(j.valeur) / 2;
      fill.style.left = j.valeur >= 0 ? '50%' : `${50 - pct}%`;
      fill.style.width = `${pct}%`;
      fill.dataset.axe = j.axe;
      track.append(fill);
      row.append(track);
      row.append(el('span', 'rel-val', j.valeur > 0 ? `+${j.valeur}` : String(j.valeur)));
      const d = o.delta ? o.delta[j.axe] : 0;
      if (d) {
        const chip = el('span', 'rel-delta', d > 0 ? `+${d}` : String(d));
        row.append(chip);
        window.setTimeout(() => chip.remove(), 1600);
      }
      bars.append(row);
    }
    card.append(bars);
    // Onglets :5 icônes distinctes (Amical, Drôle, Romantique, Méchant,
    // Farces) — les onglets verrouillés affichent un cadenas ; le palier
    // requis apparaît dans une bulle au tap.
    const tabs = el('div', 'sc-tabs');
    for (const c of CATEGORIES) {
      const requis = categorieDebloquee(c.id, o.rel);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = c.id === this.socialTab ? 'sc-tab on' : 'sc-tab';
      if (requis) b.classList.add('lock');
      b.innerHTML = GLYPHS[c.icon] ?? '';
      if (requis) {
        const lk = el('span', 'sc-tab-lock');
        lk.innerHTML = GLYPHS.cadenas ?? '';
        b.append(lk);
      }
      b.title = requis ? `${c.label} — se débloque au palier « ${requis} »` : c.label;
      b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => {
        if (requis) {
          this.scBubble(`${c.label} : palier « ${requis} » requis`);
          return;
        }
        this.socialTab = c.id;
        this.renderSocialCard();
      });
      tabs.append(b);
    }
    card.append(tabs);
    // Actions de l'onglet : cadenas SANS texte si verrouillé (le palier
    // reste dans l'info-bulle desktop uniquement).
    const list = el('div', 'sc-actions');
    const actions = SOCIAL_ACTIONS.filter((a) => a.categorie === this.socialTab);
    for (const a of actions) {
      const requis = actionDebloquee(a.id, o.rel);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = requis ? 'sc-action locked' : 'sc-action';
      const g = el('span', 'sc-ic');
      g.innerHTML = GLYPHS[requis ? 'cadenas' : a.icon] ?? '';
      b.append(g, el('span', '', a.label));
      if (requis) {
        b.setAttribute('aria-disabled', 'true');
        b.title = `Se débloque au palier « ${requis} »`;
        b.addEventListener('click', () => this.scBubble(`« ${a.label} » : palier « ${requis} » requis`));
      } else {
        b.addEventListener('click', () => o.onPick(a.id));
      }
      list.append(b);
    }
    card.append(list);
    // Ancrage : au-dessus de la tête ; SOUS le Sim si ça mordrait sur la
    // barre haute (pastille/horloge) ; bords respectés.
    card.style.left = `${o.anchor.x}px`;
    card.style.top = `${o.anchor.y}px`;
    card.classList.remove('below');
    let r = card.getBoundingClientRect();
    if (r.top < 116) {
      card.classList.add('below');
      r = card.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 8) card.classList.remove('below');
    }
    this.clampSocialCard();
  }

  /** Garde la carte entière dans l'écran. `left` est un CENTRE (le CSS fait
   *  translate(-50%)) : on décale le CENTRE, pas le bord — avant, left=16
   *  laissait le bord réel à 16−94 = −78 px (carte coupée, capture joueur
   *  IMG_6191). Refait aussi à chaque resize (barre d'adresse, rotation). */
  private clampSocialCard(): void {
    const card = this.socialCard;
    if (!card) return;
    let r = card.getBoundingClientRect();
    if (r.width === 0) return;
    // `top` est un ANCRE : le transform fait translate(-50%, -100%-14px)
    // (variante .below = +14). rect.top = top + ty — tout décalage doit
    // passer par là, sinon la carte part d'une hauteur au-dessus.
    const ty = () => (card!.classList.contains('below') ? 14 : -(r.height + 14));
    // Jamais par-dessus le BLOC DU BAS (portrait/statuts/capsules) :
    // on remonte la carte au-dessus du dock.
    const dock = this.simCardEl;
    if (dock) {
      const p = dock.getBoundingClientRect();
      const chevauche =
        r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top;
      if (chevauche) {
        card.classList.remove('below');
        card.style.top = `${Math.round(p.top + 6)}px`;
      }
    }
    r = card.getBoundingClientRect();
    if (r.top < 8) card.style.top = `${Math.round(8 - ty())}px`; // jamais coupée en haut
    if (r.left < 8) card.style.left = `${Math.round(8 + r.width / 2)}px`;
    else if (r.right > window.innerWidth - 8) {
      card.style.left = `${Math.round(window.innerWidth - 8 - r.width / 2)}px`;
    }
  }

  // ------------------------------------------------------- feuille objet

  showObjectSheet(name: string, actions: ActionChoice[], onPick: (actionId: string) => void): void {
    // Spéc étape5 : ouverture de la feuille d'objet = le bloc se referme.
    this.collapseCard();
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
