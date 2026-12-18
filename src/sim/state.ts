/** État global du jeu — structure serialisable (sauvegarde = snapshot de ceci).
 *  Toute mutation passe par apply(commande) ou step(minutes) (docs/03 §3). */

import { advanceClock, initialClock, type ClockState } from './clock';
import { decayNeeds, initialNeeds, type Needs, addNeed, clampNeed } from './needs';
import {
  addMoodlet,
  dominantEmotion,
  purgeNegativeMoodlets,
  refreshMood,
  ACTION_MOODLETS,
  type Emotion,
  type Moodlet,
} from './mood';
import {
  EMOTIONS_POSITIVES,
  SOCIAL_ACTIONS,
  pairKey,
  socialDelta,
  type Relationship,
} from './relations';
import {
  DEFAULT_OBJECTS,
  HOUSE,
  findObjectType,
  findPlaced,
  type ActionDef,
  type PlacedObject,
} from './objects';
import { REWARDS, rewardOwned } from './rewards';
import { buildNav, findPath, nearestWalkable, type NavGrid, type Vec2 } from './nav';
import { chooseAutoAction } from './autonomy';
import { pickTraits, TRAITS } from './traits';
import {
  WISH_MAX,
  WISH_NEED_TARGET,
  generateWishes,
  grantWish,
  type Wish,
  type WishCtx,
} from './wishes';

/** Version du format de sauvegarde — toute évolution structurelle l'incrémente. */
/** v2 = foyer (F1) + âge (F2) — migration v1 dans serialize.ts. */
export const SAVE_VERSION = 4;

/** Vitesse de marche en unités par minute de jeu. */
export const WALK_UNITS_PER_MINUTE = 1.6;
/** Durée de la grâce joueur : autonomie suspendue après annulation/déplacement. */
export const AUTO_HOLD_MINUTES = 60;

/** Limites du lot jouable (demi-côté). */
export const LOT_HALF = 15.2;

/** Proximité (unités) pour commencer l'utilisation d'un objet. */
const USE_DISTANCE = 0.75;
// Rapprochement (retour « il discute de loin ? ») : au-delà de TALK, on
// marche vers la cible d'abord ; au-delà de BREAK (hystérésis), la
// discussion en cours s'arrête des deux côtés. Le spawn (1,6) reste sous
// TALK : les conversations déjà proches démarrent instantanément.
const SOCIAL_TALK_DISTANCE = 1.8;
/** Intérieur de la maison (murs inclus) : on ne converse pas à travers. */
function dansMaison(x: number, z: number): boolean {
  return x >= HOUSE.x1 && x <= HOUSE.x2 && z >= HOUSE.z1 && z <= HOUSE.z2;
}
const SOCIAL_BREAK_DISTANCE = 2.4;

export interface PendingAction {
  objectId: string;
  actionId: string;
}

/** Entrée de file : action d'objet, déplacement « Go Here » (Sims 4) ou
 *  discussion — converser EST une action (retour : une seule file). */
export type QueueEntry =
  | PendingAction
  | { move: { x: number; z: number } }
  | { social: { actionId: string; targetId: string } };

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

/** Conversation en cours (R1) — chevauche l'action : multitâche. */
export interface SocialState {
  actionId: string;
  autreId: string;
  remaining: number;
  total: number;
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
  /** Conversation en cours (R1) — null = seul. */
  social: SocialState | null;
  /** Pas de nouvelle autonomie sociale avant cette minute (cooldown). */
  socialHoldUntil?: number;
  /** Conversation promise à distance : jouée à l'arrivée (approche). */
  socialPending?: { actionId: string; targetId: string } | null;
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
  /** R2 · Souhaits actifs (3 à4) — générés en début de partie et remplis. */
  wishes: Wish[];
  /** R2 · Points de satisfaction (un souhait réalisé = WISH_POINTS). */
  satisfaction: number;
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
  /** Relations par paire, clé `pairKey(a,b)` (R1) — jamais de doublon. */
  relationships: Record<string, Relationship>;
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
  /** Retire UNE discussion de la file (✕ de sa pastille). */
  | { type: 'removeQueuedSocial'; simId: string; actionId: string; targetId: string }
  /** Met fin À LA CONVERSATION en cours des deux Sims (✕ de la chip). */
  | { type: 'cancelSocial'; simId: string }
  /** Niveau d'autonomie du joueur : 0 basse, 1 moyenne, 2 haute. */
  | { type: 'setAutonomyLevel'; level: 0 | 1 | 2 }
  /** Bascule le Sim focalisé (portrait tapé ou tap sur l'avatar). */
  | { type: 'setFocus'; simId: string }
  /** Interaction sociale (R1) : acteur → cible, effet sur la paire. */
  | { type: 'socialInteract'; actorId: string; targetId: string; actionId: string }
  /** Étape3 : acheter une récompense (points → potion ou trait). */
  | { type: 'buyReward'; simId: string; rewardId: string }
  /** Étape2 : « Passer » un souhait — remplacement immédiat, gratuit
   *  (la croix rouge des whims TS4). */
  | { type: 'passWish'; simId: string; wishId: string };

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
      social: null,
      x,
      z,
      targetX: null,
      targetZ: null,
      path: [],
      pending: null,
      current: null,
      queue: [],
      wishes: [],
      satisfaction: 0,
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
  const horloge = initialClock();
  // R2 · souhaits initiaux : générés une fois le foyer connu (les autres
  // Sims nourrissent le social) — liste pleine dès la première frame.
  for (const s of sims) {
    s.wishes = generateWishes(s, {
      objects,
      others: sims
        .filter((x) => x.id !== s.id)
        .map((x) => ({ id: x.id, nom: x.nom, amitie: 0, romance: 0 })),
      clock: horloge,
    });
  }
  return {
    version: SAVE_VERSION,
    timeMinutes: 0,
    clock: horloge,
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
    relationships: {},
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
/** Contexte R2 des souhaits du Sim : objets du lot, autres Sims + relation,
 *  horloge (variété déterministe de la génération). */
function wishCtx(state: GameState, sim: SimState): WishCtx {
  const others = state.sims
    .filter((s) => s.id !== sim.id)
    .map((s) => {
      const r = state.relationships[pairKey(sim.id, s.id)];
      return { id: s.id, nom: s.nom, amitie: r?.amitie ?? 0, romance: r?.romance ?? 0 };
    });
  return { objects: state.objects, others, clock: state.clock };
}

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
    case 'passWish': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      const i = sim.wishes.findIndex((w) => w.id === cmd.wishId);
      if (i < 0) break;
      sim.wishes.splice(i, 1);
      // Remplacement immédiat (croix TS4) : régénère UN souhait hors des ids
      // déjà présents (y compris celui qu'on vient de passer) — la liste
      // garde toujours WISH_MAX, points inchangés.
      const excl = new Set(sim.wishes.map((w) => w.id));
      excl.add(cmd.wishId);
      const suite = generateWishes(sim, wishCtx(state, sim), excl);
      sim.wishes.push(...suite.slice(0, WISH_MAX - sim.wishes.length));
      break;
    }
    case 'socialInteract': {
      const acteur = findSim(state, cmd.actorId);
      const cible = findSim(state, cmd.targetId);
      const action = SOCIAL_ACTIONS.find((a) => a.id === cmd.actionId);
      if (!acteur || !cible || !action || acteur.id === cible.id) break;
      // Une approche est déjà en cours (de ce côté ou de l'autre) : on
      // n'empile pas — la conversation suivra via la file.
      if (acteur.socialPending || cible.socialPending) {
        acteur.queue.push({ social: { actionId: action.id, targetId: cible.id } });
        pump(state, acteur);
        break;
      }
      // Déjà en conversation (l'un ou l'autre) → EN FILE dans la file
      // commune : une discussion EST une action (v50, file TS4).
      if (acteur.social || cible.social) {
        acteur.queue.push({ social: { actionId: action.id, targetId: cible.id } });
        pump(state, acteur);
        break;
      }
      // À distance : on marche d'abord — relation, moodlets et durée ne
      // sont joués qu'à l'arrivée (retour « il discute de loin ? »).
      const ecart = Math.hypot(acteur.x - cible.x, acteur.z - cible.z);
      if (
        ecart > SOCIAL_TALK_DISTANCE ||
        dansMaison(acteur.x, acteur.z) !== dansMaison(cible.x, cible.z)
      ) {
        const path = findPath(state.nav, { x: acteur.x, z: acteur.z }, cible);
        if (path && path.length > 0) {
          acteur.socialPending = { actionId: action.id, targetId: cible.id };
          acteur.path = path;
          acteur.targetX = null;
          acteur.targetZ = null;
        }
        break; // injoignable : rien ne démarre, pas d'effets fantômes
      }
      const key = pairKey(acteur.id, cible.id);
      const rel = state.relationships[key] ?? { amitie: 0, romance: 0 };
      const d = socialDelta(action, acteur.traits, acteur.emotion, cible.traits, cible.emotion);
      rel.amitie = Math.max(-100, Math.min(100, rel.amitie + d.amitie));
      rel.romance = Math.max(-100, Math.min(100, rel.romance + d.romance));
      state.relationships[key] = rel;
      acteur.social = { actionId: action.id, autreId: cible.id, remaining: action.duree, total: action.duree };
      cible.social = { actionId: action.id, autreId: acteur.id, remaining: action.duree, total: action.duree };
      acteur.socialHoldUntil = state.timeMinutes + 120;
      cible.socialHoldUntil = state.timeMinutes + 120;
      // Émotions qui se communiquent : moodlet chez les deux (l'acteur d'un
      // cran moins ; source unique = la nouvelle prise remplace l'ancienne).
      const joyeux = EMOTIONS_POSITIVES.includes(acteur.emotion);
      addMoodlet(
        acteur.moodlets,
        {
          emotion: action.mood.emotion,
          intensity: Math.max(1, action.mood.intensity - 1),
          source: `social:${action.id}`,
          expiresAt: state.timeMinutes + 180,
        },
        state.timeMinutes,
      );
      addMoodlet(
        cible.moodlets,
        {
          emotion: action.mood.emotion,
          intensity: action.mood.intensity + (joyeux && d.amitie > 0 ? 1 : 0),
          source: `social:${action.id}`,
          expiresAt: state.timeMinutes + 180,
        },
        state.timeMinutes,
      );
      // Réaction visible immédiate : l'émotion des DEUX se recalcule tout de
      // suite (visage HUD, plumbob et carte sociale changent d'un coup).
      acteur.emotion = refreshMood(
        acteur.besoins,
        acteur.moodlets,
        state.timeMinutes,
        decorScore(state.objects, acteur.x, acteur.z),
      );
      cible.emotion = refreshMood(
        cible.besoins,
        cible.moodlets,
        state.timeMinutes,
        decorScore(state.objects, cible.x, cible.z),
      );
      // R2 · souhait social réalisé (les effets viennent d'être joués).
      if (acteur.wishes.some((w) => w.kind === 'social')) {
        grantWish(acteur, (w) => w.kind === 'social', wishCtx(state, acteur));
      }
      break;
    }
    case 'buyReward': {
      // Étape3 · boutique Potions & Traits : points de satisfaction →
      // potion (usage unique, effet immédiat) ou trait permanent. Toutes
      // les gardes sont ici : un achat impossible ne change RIEN (atomique).
      const sim = findSim(state, cmd.simId);
      const r = REWARDS.find((x) => x.id === cmd.rewardId);
      if (!sim || !r || sim.satisfaction < r.cout) break;
      if (r.kind === 'trait') {
        if (!r.traitId || rewardOwned(r, sim.traits)) break;
        const def = TRAITS[r.traitId];
        if (!def) break;
        sim.traits.push(r.traitId);
        if (def.humeur) {
          addMoodlet(
            sim.moodlets,
            {
              emotion: def.humeur.emotion,
              intensity: def.humeur.intensity,
              source: `trait:${r.traitId}`,
            },
            state.timeMinutes,
          );
        }
      } else if (r.potion) {
        // Potion d'humeur : moodlet « très » de3 h (source unique = pas
        // d'empilement si on en rachète une).
        addMoodlet(
          sim.moodlets,
          {
            emotion: r.potion.emotion,
            intensity: r.potion.intensity,
            expiresAt: state.timeMinutes + r.potion.minutes,
            source: `potion:${r.id}`,
          },
          state.timeMinutes,
        );
      } else if (r.purge) {
        purgeNegativeMoodlets(sim.moodlets);
      } else {
        break; // entrée de catalogue incomplète = rien (atomique)
      }
      sim.satisfaction -= r.cout;
      // Humeur recalculée tout de suite : l'effet se voit au frame suivant.
      sim.emotion = refreshMood(
        sim.besoins,
        sim.moodlets,
        state.timeMinutes,
        decorScore(state.objects, sim.x, sim.z),
      );
      break;
    }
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
      sim.socialPending = null;
      sim.targetX = null;
      sim.targetZ = null;
      sim.autoHoldUntil = state.timeMinutes + AUTO_HOLD_MINUTES;
      pump(state, sim);
      break;
    }
    case 'removeQueuedAction': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      const i = sim.queue.findIndex(
        (q) => !('move' in q) && !('social' in q) && q.objectId === cmd.objectId && q.actionId === cmd.actionId,
      );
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
    case 'removeQueuedSocial': {
      const sim = findSim(state, cmd.simId);
      if (!sim) break;
      const i = sim.queue.findIndex(
        (q) => 'social' in q && q.social.actionId === cmd.actionId && q.social.targetId === cmd.targetId,
      );
      if (i >= 0) sim.queue.splice(i, 1);
      break;
    }
    // Retour joueur : « on ne peut pas annuler une conversation en cours ».
    // Les deux Sims sortent de la discussion ; les effets déjà appliqués
    // (relation, moodlets) sont conservés — comme une action annulée.
    case 'cancelSocial': {
      const sim = findSim(state, cmd.simId);
      if (!sim?.social) break;
      const autre = findSim(state, sim.social.autreId);
      if (autre && autre.social?.autreId === sim.id) autre.social = null;
      sim.social = null;
      break;
    }
  }
}

function cancelActionsOf(sim: SimState): void {
  sim.queue.length = 0;
  sim.pending = null;
  sim.socialPending = null;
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
  if ('social' in next) {
    const cible = findSim(state, next.social.targetId);
    // Discussion en file : les DEUX Sims doivent être libres. Pas prêt →
    // remise en tête et attente : l'ordre de la file est sacré (TS4).
    if (!cible || cible.social || cible.socialPending || sim.social) {
      sim.queue.unshift(next);
      return;
    }
    apply(state, {
      type: 'socialInteract',
      actorId: sim.id,
      targetId: next.social.targetId,
      actionId: next.social.actionId,
    });
    return;
  }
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
  // Separation : au-dela de SOCIAL_BREAK_DISTANCE, la discussion s'arrete
  // des deux cotes - les effets deja joues sont conserves.
  for (const sim of state.sims) {
    if (!sim.social) continue;
    const partenaire = findSim(state, sim.social.autreId);
    if (!partenaire || partenaire.social?.autreId !== sim.id) {
      sim.social = null;
      continue;
    }
    const tropLoin =
      Math.hypot(partenaire.x - sim.x, partenaire.z - sim.z) > SOCIAL_BREAK_DISTANCE ||
      dansMaison(partenaire.x, partenaire.z) !== dansMaison(sim.x, sim.z);
    if (tropLoin) {
      sim.social = null;
      partenaire.social = null;
    }
  }
  state.timeMinutes += minutes;
  state.clock = advanceClock(state.clock, minutes);
  // Conversations (R1) : décompte commun AVANT la passe des Sims — sinon un
  // lancement au milieu de la passe serait décrémenté tout de suite chez la
  // cible seul (asymétrie, test24 h). Les effets ont été appliqués au lancement.
  for (const sim of state.sims) {
    if (sim.social) {
      sim.social.remaining -= minutes;
      if (sim.social.remaining <= 0) sim.social = null;
    }
  }
  for (const sim of state.sims) {
    decayNeeds(sim.besoins, minutes, sim.traits);
    followPath(state, sim, minutes);
    if (sim.current) tickAction(state, sim, minutes);
    // Environnement vivant (M2b) : score de décor dérivé, passé à refreshMood
    // (l'environnement n'est plus un besoin — étape1, cahier §2).
    sim.emotion = refreshMood(
      sim.besoins,
      sim.moodlets,
      state.timeMinutes,
      decorScore(state.objects, sim.x, sim.z),
    );
    // R2 · souhait de besoin : seuil85 % atteint → réalisé.
    if (sim.wishes.some((w) => w.kind === 'need')) {
      grantWish(
        sim,
        (w) =>
          w.kind === 'need' &&
          w.target in sim.besoins &&
          sim.besoins[w.target as keyof Needs] >= WISH_NEED_TARGET,
        wishCtx(state, sim),
      );
    }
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

    // R1 · autonomie sociale : à portée d'un autre Sim, jamais en route →
    // il va lui parler. Chevauche l'action en cours (multitâche « parler en
    // mangeant ») ; cooldown120 min évite le bavardage permanent. Les
    // discussions DÉJÀ commandées priment : tant qu'une est en file
    // (n'importe où), aucune nouvelle discussion autonome — pump les lance
    // en tête de file quand les deux Sims sont libres.
    if (
      !sim.social &&
      !sim.socialPending &&
      !state.sims.some((s) => s.queue.some((q) => 'social' in q)) &&
      sim.path.length === 0 &&
      state.timeMinutes >= (sim.socialHoldUntil ?? 0)
    ) {
      const autre = state.sims.find(
        (s) => s.id !== sim.id && !s.social && Math.hypot(s.x - sim.x, s.z - sim.z) <= 3.5,
      );
      if (autre) {
        apply(state, { type: 'socialInteract', actorId: sim.id, targetId: autre.id, actionId: 'discuter' });
      }
    }
  }
}

function followPath(state: GameState, sim: SimState, minutes: number): void {
  if (sim.path.length === 0) {
    if (sim.socialPending) tryStartSocial(state, sim);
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
    if (sim.socialPending) tryStartSocial(state, sim);
    if (sim.pending && !sim.current) {
      tryStartPending(state, sim);
    } else if (!sim.current && !sim.pending && sim.queue.length > 0) {
      // Déplacement joueur terminé : la file programmée reprend.
      pump(state, sim);
    }
  }
}

// A l'arrivee d'une approche : la conversation demarre (effets joues la),
// se convertit en file si le partenaire est repris, ou re-piste.
function tryStartSocial(state: GameState, sim: SimState): void {
  const pending = sim.socialPending;
  if (!pending) return;
  const target = findSim(state, pending.targetId);
  if (!target) {
    sim.socialPending = null;
    return;
  }
  const ecart = Math.hypot(sim.x - target.x, sim.z - target.z);
  if (
    ecart <= SOCIAL_TALK_DISTANCE &&
    dansMaison(sim.x, sim.z) === dansMaison(target.x, target.z)
  ) {
    const action = SOCIAL_ACTIONS.find((a) => a.id === pending.actionId);
    sim.socialPending = null;
    if (!action) return;
    if (target.social) {
      // Le partenaire a deja repris une discussion : on enchaine dans la file.
      sim.queue.push({ social: { actionId: action.id, targetId: target.id } });
      pump(state, sim);
      return;
    }
    // A portee : les effets sont joues maintenant.
    apply(state, { type: 'socialInteract', actorId: sim.id, targetId: target.id, actionId: action.id });
  } else {
    const path = findPath(state.nav, { x: sim.x, z: sim.z }, target);
    if (path && path.length > 0) {
      sim.path = path;
      sim.targetX = null;
      sim.targetZ = null;
    } else {
      sim.socialPending = null; // re-piste impossible : on abandonne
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
    // R2 · souhait d'action réalisé (l'action vient de se terminer).
    if (sim.wishes.some((w) => w.kind === 'action')) {
      grantWish(sim, (w) => w.kind === 'action' && w.target === found.def.id, wishCtx(state, sim));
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
