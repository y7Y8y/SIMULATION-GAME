/** Les 8 besoins (docs/01 §2.1) — 6 décroissants + confort + environnement contextuel. */

import { TRAITS } from './traits';

export type NeedKey =
  | 'faim'
  | 'vessie'
  | 'energie'
  | 'social'
  | 'divertissement'
  | 'hygiene'
  | 'confort'
  | 'environnement';

export const NEED_KEYS: readonly NeedKey[] = [
  'faim',
  'vessie',
  'energie',
  'social',
  'divertissement',
  'hygiene',
  'confort',
  'environnement',
] as const;

export type Needs = Record<NeedKey, number>;

/** Décroissance en points par minute de jeu (100 → 0 sans intervention).
 *  environnement ne décroît pas : il reflète le décor de la pièce (positionnel). */
export const NEED_DECAY_PER_MINUTE: Record<NeedKey, number> = {
  faim: 0.06, // ≈ 28 h
  vessie: 0.07, // ≈ 24 h
  energie: 0.055, // ≈ 30 h (le sommeil restaure)
  social: 0.04, // ≈ 42 h
  divertissement: 0.045, // ≈ 37 h
  hygiene: 0.05, // ≈ 33 h
  confort: 0.02, // lent
  environnement: 0,
};

export function initialNeeds(): Needs {
  return {
    faim: 80,
    vessie: 80,
    energie: 90,
    social: 70,
    divertissement: 70,
    hygiene: 80,
    confort: 60,
    environnement: 50,
  };
}

export function clampNeed(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

/** Décroissance sur `minutes` (mute `needs`, retourne le même objet). */
export function decayNeeds(needs: Needs, minutes: number, traits?: readonly string[]): Needs {
  if (minutes <= 0) return needs;
  for (const key of NEED_KEYS) {
    let rate = NEED_DECAY_PER_MINUTE[key];
    if (rate > 0 && traits) {
      for (const t of traits) rate *= TRAITS[t]?.decay?.[key] ?? 1;
    }
    if (rate > 0) needs[key] = clampNeed(needs[key] - rate * minutes);
  }
  return needs;
}

/** Applique un gain (ex. manger +40 faim) avec plafond 100. */
export function addNeed(needs: Needs, key: NeedKey, delta: number): Needs {
  needs[key] = clampNeed(needs[key] + delta);
  return needs;
}

export type NeedState = 'vert' | 'jaune' | 'rouge';

/** Seuils d'affichage alignés35 % /15 % (refonte étape6) :
 *  vert ≥35, jaune ≥15, rouge <15 — tests inchangés (50/30/10). */
export function needState(v: number): NeedState {
  if (v >= 35) return 'vert';
  if (v >= 15) return 'jaune';
  return 'rouge';
}

/** Besoin le plus critique (le plus bas) — priorise l'autonomie. */
export function worstNeed(needs: Needs): { key: NeedKey; value: number } {
  let key: NeedKey = 'faim';
  let value = Infinity;
  for (const k of NEED_KEYS) {
    if (needs[k] < value) {
      value = needs[k];
      key = k;
    }
  }
  return { key, value };
}

/** Moyenne des 6 besoins décroissants (confort/environnement exclus : contextuels). */
export function coreNeedAverage(needs: Needs): number {
  const keys: NeedKey[] = ['faim', 'vessie', 'energie', 'social', 'divertissement', 'hygiene'];
  let sum = 0;
  for (const k of keys) sum += needs[k];
  return sum / keys.length;
}
