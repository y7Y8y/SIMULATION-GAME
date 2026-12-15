/** État global du jeu — structure serialisable (sauvegarde = snapshot de ceci).
 *  Toute mutation passe par apply(commande) ou step(minutes) (docs/03 §3). */

import { advanceClock, initialClock, type ClockState } from './clock';
import { decayNeeds, initialNeeds, type Needs, addNeed, clampNeed } from './needs';
import { addMoodlet, dominantEmotion, refreshMood, ACTION_MOODLETS, type Emotion, type Moodlet } from './mood';
import {
  DEFAULT_OBJECTS,
  findObjectType,
  findPlaced,
  type ActionDef,
  type PlacedObject,
} from './objects';
import { buildNav, findPath, nearestWalkable, type NavGrid, type Vec2 } from './nav';
import { chooseAutoAction } from './autonomy';
import { pickTraits, TRAITS } from './traits';

/** Version du format de sauvegarde — toute évolution structurelle l'incrémente. */
/** v2 = foyer (F1) + âge (F2) — migration v1 dans serialize.ts. */
export const SAVE_VERSION = 2;

/** Vitesse de marche en unités par minute de jeu. */
export const WALK_UNITS_PER_MINUTE = 1.6;
/** Durée de la grâce joueur : autonomie suspendue après annulation/déplacement. */
export const AUTO_HOLD_MINUTES = 60;

/** Limites du lot jouable (demi-côté). */
export const LOT_HALF = 15.2;

/** Proximité (unités) pour commencer l'utilisation d'un objet. */
const USE_DISTANCE = 0.75;

export interface PendingAction {
  objectId: string;
  actionId: string;
}

/** Entrée de file : action d'objet, ou déplacement « Go Here » (Sims 4). */
export type QueueEntry = PendingAction | { move: { x: number; z: number } };

export interface CurrentAction extends PendingAction {
  /** Minutes restantes. */
  remaining: number;
  total: number;
}

/** Les8 étapes de vie (roadmap §1) — donnée prête, branchement en R7. */
export type LifeStage =
  | 'bebe'
  | 'nourrisson'
  | 'bambin'
  | 'enfant'
  | 'ado'
  | 'jeuneAdulte'
  | 'adulte'
  | 'senior';

/** Foyer (F1) : unité de base — argent, lot, membres, statut. */
export interface Household {
  id: string;
  nomFamille: string;
  /** Fonds du foyer (devise nommée en R4). */
  fonds: number;
  lotId: string;
  membres: string[];
  /** 'joué' = piloté par le joueur ; 'simulé' = géré en léger (R6). */
  statut: 'joue' | 'simule';
}

export interface SimState {
  id: string;
  nom: string;
  /** Jours de jeu (âge). */
  ageDays: number;
  /** Étape de vie (F2) — défaut adulte, comportements branchés en R7. */
  lifeStage: LifeStage;
  /** Minute de jeu de naissance (âge absolu = timeMinutes − naissanceMinutes). */
  naissanceMinutes: number;
  traits: string[];
  /** Dernières actions lancées (variété/satiété de l'IA — M2). */
  recentActions: string[];
  besoins: Needs;
  moodlets: Moodlet[];
  /** Dérivée — recalculée à chaque step. */
  emotion: Emotion;
  /** Position logique sur le terrain. */
  x: number;
  z: number;
  /** Cible finale (direction/regard) — null = immobile. */
  targetX: number | null;
  targetZ: number | null;
  /** Itinéraire restant à suivre (waypoints). */
  path: Vec2[];
  /** Action en attente (chemin vers l'objet en cours). */
  pending: PendingAction | null;
  /** Action en cours de réalisation. */
  current: CurrentAction | null;
  /** File d'attente d'actions. */
  queue: QueueEntry[];
  /** Grâce joueur : l'autonomie reste suspendue jusqu'à `timeMinutes`
   *  après une annulation/déplacement joueur — sinon elle reprend la main
   *  immédiatement et le joueur « ne peut plus déplacer » son Sim. */
  autoHoldUntil?: number;
}

export interface GameState {
  version: number;
  /** Minutes absolues depuis le début de la partie. */
  timeMinutes: number;
  clock: ClockState;
  /** Vitesse : 0 pause, 1 normal, 2 rapide, 3 ultra. */
  speed: 0 | 1 | 2 | 3;
  /** Niveau d'autonomie du joueur : 0 basse, 1 moyenne, 2 haute. */
  autonomyLevel: 0 | 1 | 2;
  sims: SimState[];
  /** Sim focalisé (HUD, taps, caméra) — id parmi `sims`. */
  focus: string;
  /** Foyers de la partie (F1) — le joueur est `playerHouseholdId`. */
  households: Household[];
  playerHouseholdId: string;
  /** Objets posés sur le lot (serialisés). */
  objects: PlacedObject[];
  /** Seed du RNG de la partie. */
  seed: number;
  /** Grille de navigation — construite après chargement, jamais sérialisée. */
  nav: NavGrid;
}

export type Command =
  | { type: 'setSpeed'; speed: 0 | 1 | 2 | 3 }
  | { type: 'moveSimTo'; simId: string; x: number; z: number }
  | { type: 'enqueueAction'; simId: string; objectId: string; actionId: string }
  | { type: 'cancelActions'; simId: string }
  /** Annule UNIQUEMENT l'action en cours — la file continue. */
  | { type: 'cancelCurrentAction'; simId: string }
  /** Retire UNE action de la file (tap sur sa pastille). */
  | { type: 'removeQueuedAction'; simId: string; objectId: string; actionId: string }
  /** Retire UN déplacement « Go Here » précis de la file (sa ✕). */
  | { type: 'removeQueuedMove'; simId: string; x: number; z: number }
  /** Niveau d'autonomie du joueur : 0 basse, 1 moyenne, 2 haute. */
  | { type: 'setAutonomyLevel'; level: 0 | 1 | 2 }
  /** Bascule le Sim focalisé (portrait tapé ou tap sur l'avatar). */
  | { type: 'setFocus'; simId: string };

/** Apport d'environnement des objets à moins de 7 m (contextuel, M2b). */
const DECOR_SCORE: Record<string, number> = {
  plante: 18,
  reverbere: 6,
  tv: 6,
  canape: 6,
  lit: 6,
  planDeTravail: 6,
  douche: 8,
  wc: 6,
  frigo: 4,
  boite: 3,
  arbre: 4,
  rocher: 2,
  poubelle: -10,
};

/** Environnement du Sim : base 30 + objets décoratifs proches. */
function decorScore(objects: readonly PlacedObject[], x: number, z: number): number {
  let s = 30;
  for (const o of objects) {
    const v = DECOR_SCORE[o.typeId];
    if (v !== undefined && Math.hypot(o.x - x, o.z - z) <= 7) s += v;
  }
  return clampNeed(s);
}

/** Prénoms du foyer (déterministe par seed — le CAS viendra en M3). */
const PRENOMS = ['Léa', 'Nora', 'Sacha', 'Inès', 'Maya', 'Tom'];

export function createInitialState(seed: number, playerName = 'Alex', nSims = 1): GameState {
  const objects = DEFAULT_OBJECTS.map((o) => ({ ...o, use: { ...o.use } }));
  const makeSim = (id: string, nom: string, traits: readonly string[], x: number, z: number): SimState => {
    const sim: SimState = {
      id,
      nom,
      ageDays: 0,
      lifeStage: 'adulte',
      naissanceMinutes: 0,
      traits: [...traits],
      recentActions: [],
      besoins: initialNeeds(),
      moodlets: [],
      emotion: 'bien',
      x,
      z,
      targetX: null,
      targetZ: null,
      path: [],
      pending: null,
      current: null,
      queue: [],
    };
    // Moodlets de personnalité (permanents) — M2.
    for (const tid of traits) {
      const h = TRAITS[tid]?.humeur;
      if (h) sim.moodlets.push({ emotion: h.emotion, intensity: h.intensity, source: `trait:${tid}` });
    }
    return sim;
  };
  const sims: SimState[] = [makeSim('sim-1', playerName, pickTraits(seed), 2, 4)];
  if (nSims > 1) {
    // Deuxième membre : traits tirés à graine décalée, à côté du spawn.
    sims.push(
      makeSim('sim-2', PRENOMS[(seed >>> 3) % PRENOMS.length]!, pickTraits(seed + 977), 3.6, 4),
    );
  }
  return {
    version: SAVE_VERSION,
    timeMinutes: 0,
    clock: initialClock(),
    speed: 1,
    autonomyLevel: 1,
    sims,
    focus: 'sim-1',
    households: [
      {
        id: 'foyer-1',
        // Nom de famille : le prénom en tient lieu jusqu'au CAS (R3).
        nomFamille: playerName,
        fonds: 20_000,
        lotId: 'lot-joueur',
        membres: sims.map((s) => s.id),
        statut: 'joue',
      },
    ],
    playerHouseholdId: 'foyer-1',
    objects,
    seed,
    nav: buildNav(objects),
  };
}

export function findSim(state: GameState, simId: string): SimState | undefined {
  return state.sims.find((s) => s.id === simId);
}

/** Définition d'une action pour un objet posé (null si inconnue). */
export function actionFor(objects: readonly PlacedObject[], objectId: string, actionId: string): { def: ActionDef; placed: PlacedObject } | null {
  const placed = findPlaced(objects, objectId);
  if (!placed) return null;
  const type = findObjectType(placed.typeId);
  const def = type.actions.find((a) => a.id === actionId);
  if (!def) return null;
  return { def, placed };
}

// ------------------------------------------------------------------ commandes

/** Point d'entrée unique des mutations externes (UI, IA). */
export function apply(state: GameState, cmd: Command): void {
  switch (cmd.type) {
    case 'setSpeed':
      state.speed = cmd.speed;
      break;
    case 'setAutonomyLevel':
      state.autonomyLevel = cmd.level;
      break;
    case 'setFocus':
      if (state.sims.some((s) => s.id === cmd.simId)) state.focus = cmd.simId;
      break;
    case 'moveSimTo': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      // « Go Here » type Sims 4 (recherche docs/05 D21) : le déplacement ne
      // coupe JAMAIS l'action en cours — il rejoint la file et attend son
      // tour. Plusieurs déplacements peuvent être PROGRAMMÉS d'affilée
      // (retour utilisateur : marche → manger → marche → …) ; la ✕ retire
      // le déplacement visé (x/z). Le trajet en cours n'est jamais touché.
      const x = Math.max(-LOT_HALF, Math.min(LOT_HALF, cmd.x));
      const z = Math.max(-LOT_HALF, Math.min(LOT_HALF, cmd.z));
      // Le point exact du tap peut être dans un obstacle : on vise le
      // marchable le plus proche (bord de lot, meuble, arbre…).
      const goal = nearestWalkable(state.nav, x, z);
      if (!goal) break;
      sim.queue.push({ move: { x: goal.x, z: goal.z } });
      pump(state, sim);
      break;
    }
    case 'enqueueAction': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      const found = actionFor(state.objects, cmd.objectId, cmd.actionId);
      if (!found) break;
      sim.queue.push({ objectId: cmd.objectId, actionId: cmd.actionId });
      pump(state, sim);
      break;
    }
    case 'cancelActions': {
      const sim = findSim(state, cmd.simId);
      if (sim) {
        cancelActionsOf(sim);
        sim.autoHoldUntil = state.timeMinutes + AUTO_HOLD_MINUTES;
      }
      break;
    }
    // ✕ de la ligne d'action : annule SEULEMENT l'action en cours / en route,
    // la file continue (chaque action de la file s'annule aussi seule, par un
    // tap sur sa pastille).
    case 'cancelCurrentAction': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      sim.current = null;
      sim.pending = null;
      sim.path = [];
      sim.targetX = null;
      sim.targetZ = null;
      sim.autoHoldUntil = state.timeMinutes + AUTO_HOLD_MINUTES;
      pump(state, sim);
      break;
    }
    case 'removeQueuedAction': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      const i = sim.queue.findIndex((q) => !('move' in q) && q.objectId === cmd.objectId && q.actionId === cmd.actionId);
      if (i >= 0) sim.queue.splice(i, 1);
      break;
    }
    case 'removeQueuedMove': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      const i = sim.queue.findIndex(
        (q) => 'move' in q && q.move.x === cmd.x && q.move.z === cmd.z,
      );
      if (i >= 0) sim.queue.splice(i, 1);
      break;
    }
  }
}

function cancelActionsOf(sim: SimState): void {
  sim.queue.length = 0;
  sim.pending = null;
  sim.current = null;
  sim.path = [];
  sim.targetX = null;
  sim.targetZ = null;
}

/** Prend la prochaine action de la file et lance le chemin vers l'objet. */
function pump(state: GameState, sim: SimState): void {
  // path>0 : un déplacement joueur en cours passe AVANT la suite de la file
  // (il reprend à l'arrivée via followPath) — jamais rabattu.
  if (sim.current || sim.pending || sim.path.length > 0 || sim.queue.length === 0) return;
  const next = sim.queue.shift()!;
  if ('move' in next) {
    const path = findPath(state.nav, { x: sim.x, z: sim.z }, next.move);
    if (path.length === 0) {
      pump(state, sim); // déjà sur place / introuvable : on enchaîne
      return;
    }
    sim.path = path;
    sim.targetX = next.move.x;
    sim.targetZ = next.move.z;
    return;
  }
  const found = actionFor(state.objects, next.objectId, next.actionId);
  if (!found) {
    pump(state, sim); // action invalide : on enchaîne avec la suivante
    return;
  }
  const goal = nearestWalkable(state.nav, found.placed.use.x, found.placed.use.z);
  const path = goal ? findPath(state.nav, { x: sim.x, z: sim.z }, goal) : [];
  if (path.length === 0 && !isNearUse(sim, found.placed.use)) {
    pump(state, sim); // inaccessible : on abandonne cette action
    return;
  }
  // Historique récent : sert à la variété/satiété de l'IA (M2).
  sim.recentActions.unshift(next.actionId);
  if (sim.recentActions.length > 5) sim.recentActions.pop();
  sim.pending = next;
  sim.path = path;
  sim.targetX = goal ? goal.x : found.placed.use.x;
  sim.targetZ = goal ? goal.z : found.placed.use.z;
}

function isNearUse(sim: SimState, use: Vec2): boolean {
  return Math.hypot(sim.x - use.x, sim.z - use.z) <= USE_DISTANCE;
}

// ------------------------------------------------------------------- simulation

/** Avance la simulation de `minutes` de jeu (appelé par la boucle principale). */
export function step(state: GameState, minutes: number): void {
  if (minutes <= 0) return;
  state.timeMinutes += minutes;
  state.clock = advanceClock(state.clock, minutes);
  for (const sim of state.sims) {
    decayNeeds(sim.besoins, minutes, sim.traits);
    // Environnement vivant : base + objets décoratifs à moins de 7 m (M2b).
    sim.besoins.environnement = decorScore(state.objects, sim.x, sim.z);
    followPath(state, sim, minutes);
    if (sim.current) tickAction(state, sim, minutes);
    sim.emotion = refreshMood(sim.besoins, sim.moodlets, state.timeMinutes);
    // Autonomie fondation : inactif + besoin critique → il enclenche lui-même
    // son action (aucune file en cours = le joueur garde la main sinon ;
    // hold = grâce après annulation joueur, pour ne pas lui reprendre la main).
    if (
      !sim.current &&
      !sim.pending &&
      sim.queue.length === 0 &&
      sim.path.length === 0 &&
      state.timeMinutes >= (sim.autoHoldUntil ?? 0)
    ) {
      // Objet en cours chez un AUTRE Sim : jamais proposé (la file d'attente
      // se libère toute seule — verrou multi-Sims).
      const pris = new Set<string>();
      for (const autre of state.sims) {
        if (autre !== sim && autre.current) pris.add(autre.current.objectId);
      }
      const auto = chooseAutoAction(sim.besoins, state.objects, {
        traits: sim.traits,
        recentActions: sim.recentActions,
        x: sim.x,
        z: sim.z,
        emotion: sim.emotion,
        niveau: state.autonomyLevel,
        busy: pris,
      });
      if (auto) {
        apply(state, { type: 'enqueueAction', simId: sim.id, objectId: auto.objectId, actionId: auto.actionId });
      }
    }
  }
}

function followPath(state: GameState, sim: SimState, minutes: number): void {
  if (sim.path.length === 0) {
    if (sim.pending && !sim.current) {
      tryStartPending(state, sim);
    } else if (!sim.current && !sim.pending && sim.queue.length > 0) {
      // Déplacement joueur sans trajet exploitable : la file suit son cours.
      pump(state, sim);
    }
    return;
  }
  let budget = WALK_UNITS_PER_MINUTE * minutes;
  while (budget > 0 && sim.path.length > 0) {
    const wp = sim.path[0]!;
    const dx = wp.x - sim.x;
    const dz = wp.z - sim.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= budget) {
      sim.x = wp.x;
      sim.z = wp.z;
      budget -= dist;
      sim.path.shift();
    } else {
      sim.x += (dx / dist) * budget;
      sim.z += (dz / dist) * budget;
      budget = 0;
    }
  }
  if (sim.path.length === 0) {
    sim.targetX = null;
    sim.targetZ = null;
    if (sim.pending && !sim.current) {
      tryStartPending(state, sim);
    } else if (!sim.current && !sim.pending && sim.queue.length > 0) {
      // Déplacement joueur terminé : la file programmée reprend.
      pump(state, sim);
    }
  }
}

function tryStartPending(state: GameState, sim: SimState): void {
  const pending = sim.pending;
  if (!pending) return;
  // Objet occupé par un AUTRE Sim : on garde la position et on re-teste à
  // chaque pas (personne ne démarre deux fois sur le même meuble).
  const pris = state.sims.some((s) => s !== sim && s.current?.objectId === pending.objectId);
  if (pris) return;
  const found = actionFor(state.objects, pending.objectId, pending.actionId);
  if (!found || !isNearUse(sim, found.placed.use)) {
    // Jamais arrivé (ou objet disparu) : on abandonne proprement
    sim.pending = null;
    sim.targetX = null;
    sim.targetZ = null;
    pump(state, sim);
    return;
  }
  sim.current = {
    objectId: pending.objectId,
    actionId: pending.actionId,
    remaining: found.def.durationMin,
    total: found.def.durationMin,
  };
  sim.pending = null;
}

function tickAction(state: GameState, sim: SimState, minutes: number): void {
  const cur = sim.current!;
  const found = actionFor(state.objects, cur.objectId, cur.actionId);
  if (!found) {
    sim.current = null;
    pump(state, sim);
    return;
  }
  // Effets répartis proportionnellement au temps passé
  const progress = Math.min(minutes, cur.remaining) / cur.total;
  for (const [key, total] of Object.entries(found.def.effects)) {
    if (typeof total === 'number') {
      addNeed(sim.besoins, key as keyof Needs, total * progress);
    }
  }
  cur.remaining -= minutes;
  if (cur.remaining <= 0) {
    // Moodlet d'activité : chaque action terminée laisse une petite humeur.
    const mood = ACTION_MOODLETS[found.def.id];
    if (mood) {
      // Un trait amplifie « son » action (Gourmand +1 sur manger…).
      let intensity = mood.intensity;
      for (const t of sim.traits) intensity += TRAITS[t]?.moodBonus?.[found.def.id] ?? 0;
      addMoodlet(
        sim.moodlets,
        {
          emotion: mood.emotion,
          intensity,
          source: `act:${found.def.id}`,
          expiresAt: state.timeMinutes + mood.minutes,
        },
        state.timeMinutes,
      );
    }
    sim.current = null;
    pump(state, sim);
  }
}

/** Durée de vie d'un jour de jeu complet (reset des compteurs d'âge). */
export function onNewDay(state: GameState): void {
  for (const sim of state.sims) sim.ageDays += 1;
}

/** Utilitaire d'émotion pour la vue/UI. */
export function emotionOf(state: GameState, simId: string): Emotion {
  return findSim(state, simId)?.emotion ?? 'bien';
}

export { dominantEmotion };
