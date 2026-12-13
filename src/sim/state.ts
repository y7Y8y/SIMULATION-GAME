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
  | { type: 'moveSim'; simId: string; x: number; z: number };

export function createInitialState(seed: number, playerName = 'Alex'): GameState {
  const sim: SimState = {
    id: 'sim-1',
    nom: playerName,
    ageDays: 0,
    traits: [],
    besoins: initialNeeds(),
    moodlets: [],
    emotion: 'bien',
    x: 6,
    z: 6,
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
        sim.x = cmd.x;
        sim.z = cmd.z;
      }
      break;
    }
  }
}

/** Avance la simulation de `minutes` de jeu (appelé par la boucle principale). */
export function step(state: GameState, minutes: number): void {
  if (minutes <= 0) return;
  state.timeMinutes += minutes;
  state.clock = advanceClock(state.clock, minutes);
  for (const sim of state.sims) {
    decayNeeds(sim.besoins, minutes);
    sim.emotion = refreshMood(sim.besoins, sim.moodlets, state.timeMinutes);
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
