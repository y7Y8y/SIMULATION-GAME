/** État global du jeu — structure serialisable (sauvegarde = snapshot de ceci).
 *  Toute mutation passe par apply(commande) ou step(minutes) (docs/03 §3). */

import { advanceClock, initialClock, type ClockState } from './clock';
import { decayNeeds, initialNeeds, type Needs } from './needs';
import { dominantEmotion, refreshMood, type Emotion, type Moodlet } from './mood';

/** Version du format de sauvegarde — toute évolution structurelle l'incrémente. */
export const SAVE_VERSION = 1;

export interface SimState {
  id: string;
  nom: string;
  /** Jours de jeu (âge). */
  ageDays: number;
  traits: string[];
  besoins: Needs;
  moodlets: Moodlet[];
  /** Dérivée — recalculée à chaque step. */
  emotion: Emotion;
  /** Position logique sur le terrain (unités de grille, y = hauteur ignorée). */
  x: number;
  z: number;
  /** Cible de déplacement (null = immobile). */
  targetX: number | null;
  targetZ: number | null;
}

export interface GameState {
  version: number;
  /** Minutes absolues depuis le début de la partie (usage moodlets/événements). */
  timeMinutes: number;
  clock: ClockState;
  /** Vitesse : 0 pause, 1 normal, 2 rapide, 3 ultra (multiplieurs dans clock.ts). */
  speed: 0 | 1 | 2 | 3;
  sims: SimState[];
  /** Seed du RNG de la partie — dans la sauvegarde pour rejouabilité. */
  seed: number;
}

export type Command =
  | { type: 'setSpeed'; speed: 0 | 1 | 2 | 3 }
  | { type: 'moveSim'; simId: string; x: number; z: number }
  | { type: 'moveSimTo'; simId: string; x: number; z: number };

/** Limites du lot jouable (demi-côté :32 unités de large). */
export const LOT_HALF = 15.2;

/** Vitesse de marche en unités par minute de jeu (1,6 u/min ≈ pas naturel). */
export const WALK_UNITS_PER_MINUTE = 1.6;

export function createInitialState(seed: number, playerName = 'Alex'): GameState {
  const sim: SimState = {
    id: 'sim-1',
    nom: playerName,
    ageDays: 0,
    traits: [],
    besoins: initialNeeds(),
    moodlets: [],
    emotion: 'bien',
    x: 2,
    z: 4,
    targetX: null,
    targetZ: null,
  };
  return {
    version: SAVE_VERSION,
    timeMinutes: 0,
    clock: initialClock(),
    speed: 1,
    sims: [sim],
    seed,
  };
}

export function findSim(state: GameState, simId: string): SimState | undefined {
  return state.sims.find((s) => s.id === simId);
}

/** Point d'entrée unique des mutations externes (UI, IA). */
export function apply(state: GameState, cmd: Command): void {
  switch (cmd.type) {
    case 'setSpeed':
      state.speed = cmd.speed;
      break;
    case 'moveSim': {
      const sim = findSim(state, cmd.simId);
      if (sim) {
        sim.x = clampLot(cmd.x);
        sim.z = clampLot(cmd.z);
        sim.targetX = null;
        sim.targetZ = null;
      }
      break;
    }
    case 'moveSimTo': {
      const sim = findSim(state, cmd.simId);
      if (sim) {
        sim.targetX = clampLot(cmd.x);
        sim.targetZ = clampLot(cmd.z);
      }
      break;
    }
  }
}

function clampLot(v: number): number {
  return Math.max(-LOT_HALF, Math.min(LOT_HALF, v));
}

/** Avance la simulation de `minutes` de jeu (appelé par la boucle principale). */
export function step(state: GameState, minutes: number): void {
  if (minutes <= 0) return;
  state.timeMinutes += minutes;
  state.clock = advanceClock(state.clock, minutes);
  for (const sim of state.sims) {
    decayNeeds(sim.besoins, minutes);
    moveToward(sim, minutes);
    sim.emotion = refreshMood(sim.besoins, sim.moodlets, state.timeMinutes);
  }
}

/** Déplacement continu vers la cible (aucun dépassement). */
function moveToward(sim: SimState, minutes: number): void {
  if (sim.targetX === null || sim.targetZ === null) return;
  const dx = sim.targetX - sim.x;
  const dz = sim.targetZ - sim.z;
  const dist = Math.hypot(dx, dz);
  const maxStep = WALK_UNITS_PER_MINUTE * minutes;
  if (dist <= maxStep) {
    sim.x = sim.targetX;
    sim.z = sim.targetZ;
    sim.targetX = null;
    sim.targetZ = null;
  } else if (dist > 1e-9) {
    sim.x += (dx / dist) * maxStep;
    sim.z += (dz / dist) * maxStep;
  }
}

/** Durée de vie d'un jour de jeu complet (réinitialise les compteurs d'âge). */
export function onNewDay(state: GameState): void {
  for (const sim of state.sims) sim.ageDays += 1;
}

/** Utilitaire d'émotion pour la vue/UI. */
export function emotionOf(state: GameState, simId: string): Emotion {
  return findSim(state, simId)?.emotion ?? 'bien';
}

export { dominantEmotion };
