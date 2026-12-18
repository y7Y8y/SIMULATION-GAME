/** Sérialisation de la sauvegarde : JSON versionné, la grille de navigation
 *  est exclue (recalculée au chargement — elle est dérivée des objets). */

import {
  SAVE_VERSION,
  createInitialState,
  type GameState,
} from './state';
import { buildNav } from './nav';
import type { PlacedObject } from './objects';
import { normalizeWishes } from './wishes';
import { NEED_KEYS, clampNeed, initialNeeds, type Needs } from './needs';

export function serializeState(state: GameState): string {
  return JSON.stringify(state, (key, value) => (key === 'nav' ? undefined : value));
}

function isPlacedObject(v: unknown): v is PlacedObject {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.typeId === 'string' &&
    typeof o.x === 'number' &&
    typeof o.z === 'number' &&
    typeof o.use === 'object' &&
    o.use !== null
  );
}

/** Migration v3 → v4 (étape1) : les8 anciennes clés perdent confort et
 *  environnement ; les6 clés du cahier sont garanties (absente ou folle =
 *  valeur initiale). Une ancienne sauvegarde se charge sans erreur. */
function besoins6(brut: unknown): Needs {
  const anc = (typeof brut === 'object' && brut !== null ? brut : {}) as Partial<Needs>;
  const out = initialNeeds();
  for (const k of NEED_KEYS) {
    const v = anc[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = clampNeed(v);
  }
  return out;
}

/** Restaure un état depuis le JSON. Retourne null si le fichier est invalide
 *  (une sauvegarde corrompue ne doit jamais casser le jeu — docs/03 §5). */
export function deserializeState(json: string): GameState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Partial<GameState>;
  // Migration : v1 (avant foyer/âge), v2 (avant file unique) et v3 (8 besoins)
  // sont acceptés et relevés en version courante ; toute autre = fichier refusé
  // (jamais de crash, docs/03 §5).
  const version = s.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > SAVE_VERSION) {
    return null;
  }
  if (!Array.isArray(s.sims) || s.sims.length === 0) return null;
  if (!Array.isArray(s.objects) || !s.objects.every(isPlacedObject)) return null;
  if (typeof s.seed !== 'number' || typeof s.timeMinutes !== 'number') return null;
  for (const sim of s.sims) {
    if (typeof sim !== 'object' || sim === null) return null;
    if (typeof sim.nom !== 'string' || typeof sim.x !== 'number' || typeof sim.z !== 'number') {
      return null;
    }
    if (typeof sim.besoins !== 'object' || sim.besoins === null) return null;
  }

  // Structure minimale : on reconstruit ce qui manque proprement
  const seed = s.seed; // variable locale : le restant du rétrécissement survive aux closures
  const state = createInitialState(seed);
  state.timeMinutes = s.timeMinutes;
  state.version = SAVE_VERSION; // la partie repart en version courante
  if (s.clock && typeof s.clock.day === 'number' && typeof s.clock.minuteOfDay === 'number') {
    state.clock = { day: s.clock.day, minuteOfDay: s.clock.minuteOfDay };
  }
  if (s.speed === 0 || s.speed === 1 || s.speed === 2 || s.speed === 3) state.speed = s.speed;
  if (s.autonomyLevel === 0 || s.autonomyLevel === 1 || s.autonomyLevel === 2) {
    state.autonomyLevel = s.autonomyLevel;
  }
  state.objects = s.objects.map((o) => ({ ...o, use: { ...o.use } }));
  const simsBruts = s.sims; // local : le rétrécissement vit dans la closure
  state.sims = simsBruts.map((sim) => {
    // Migration v2 → v3 : la file de discussions du Sim devient des entrées
    // de la file commune (converser est une action, comme les autres) ; le
    // champ v2 n'est pas repris (une sauvegarde v3 ne le contient plus).
    const brut = sim as typeof sim & { socialQueue?: unknown; wishes?: unknown; satisfaction?: unknown };
    const socV2 = brut.socialQueue;
    delete brut.socialQueue;
    const fileSociale: { social: { actionId: string; targetId: string } }[] = Array.isArray(socV2)
      ? socV2
          .filter(
            (q): q is { actionId: string; targetId: string } =>
              !!q &&
              typeof (q as { actionId?: unknown }).actionId === 'string' &&
              typeof (q as { targetId?: unknown }).targetId === 'string',
          )
          .map((q) => ({ social: { actionId: q.actionId, targetId: q.targetId } }))
      : [];
    return {
      ...createInitialState(seed).sims[0]!,
      ...sim,
      besoins: besoins6(sim.besoins),
      moodlets: Array.isArray(sim.moodlets) ? sim.moodlets : [],
      path: Array.isArray(sim.path) ? sim.path : [],
      queue: [...(Array.isArray(sim.queue) ? sim.queue : []), ...fileSociale],
      pending: sim.pending ?? null,
      current: sim.current ?? null,
      social:
        sim.social && typeof sim.social.actionId === 'string' && typeof sim.social.remaining === 'number'
          ? sim.social
          : null,
      // R2 · migration : les vieilles sauvegarde (sans souhaits) en
      // régénèrent ; une liste valide est conservée et bornée. Les points
      // absents valent0.
      wishes: normalizeWishes(
        brut.wishes,
        { besoins: sim.besoins, traits: sim.traits, emotion: sim.emotion },
        {
          objects: state.objects,
          others: simsBruts
            .filter((x) => x !== sim)
            .map((x) => ({ id: x.id, nom: x.nom, amitie: 0, romance: 0 })),
          clock: state.clock,
        },
      ),
      satisfaction:
        typeof brut.satisfaction === 'number' && Number.isFinite(brut.satisfaction)
          ? brut.satisfaction
          : 0,
    };
  });
  // Focus (absent des vieilles sauvegarde → premier Sim).
  state.focus =
    typeof s.focus === 'string' && state.sims.some((x) => x.id === s.focus)
      ? s.focus
      : state.sims[0]!.id;
  // Relations (R1) : objet sain ou vide (l'absence = aucune relation).
  state.relationships =
    s.relationships && typeof s.relationships === 'object' ? s.relationships : {};
  // Foyer (F1) : v2 l'hydrate ; v1 le reconstitue à partir des Sims (perte nulle).
  const hhs = Array.isArray(s.households)
    ? s.households.filter((h) => h && typeof h.id === 'string' && Array.isArray(h.membres))
    : [];
  if (hhs.length > 0) {
    state.households = hhs;
    state.playerHouseholdId =
      typeof s.playerHouseholdId === 'string' ? s.playerHouseholdId : hhs[0]!.id;
  } else {
    state.households = [
      {
        id: 'foyer-1',
        nomFamille: state.sims[0]!.nom,
        fonds: 20_000,
        lotId: 'lot-joueur',
        membres: state.sims.map((x) => x.id),
        statut: 'joue',
      },
    ];
    state.playerHouseholdId = 'foyer-1';
  }
  state.nav = buildNav(state.objects);
  return state;
}
