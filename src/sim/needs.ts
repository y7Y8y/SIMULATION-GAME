/** Les 6 besoins (cahier §2) : faim, vessie, hygiène, social, divertissement,
 *  énergie. Confort et Décor ont QUITTÉ les besoins (étape1) : le confort est
 *  une source d'humeur (moodlets d'action), le décor un moodlet d'environnement. */

import { TRAITS } from './traits';

/** Ordre d'affichage = grille2 colonnes ×3 lignes (cahier §2) :
 *  colonne gauche faim/vessie/hygiène, colonne droite social/divertissement/
 *  énergie → en grille row-major : L R L R L R. */
export type NeedKey =
  | 'faim'
  | 'social'
  | 'vessie'
  | 'divertissement'
  | 'hygiene'
  | 'energie';

export const NEED_KEYS: readonly NeedKey[] = [
  'faim',
  'social',
  'vessie',
  'divertissement',
  'hygiene',
  'energie',
] as const;

/** Besoins PHYSIQUES : ce sont eux qui donnent « Mal à l'aise » (étape1,
 *  TS4 : Uncomfortable vient de faim/vessie/hygiène/énergie — pas social
 *  ni divertissement). */
export const PHYSICAL_KEYS: readonly NeedKey[] = ['faim', 'vessie', 'hygiene', 'energie'];

export type Needs = Record<NeedKey, number>;

/** Décroissance en points par minute de jeu (100 → 0 sans intervention). */
export const NEED_DECAY_PER_MINUTE: Record<NeedKey, number> = {
  faim: 0.06, // ≈ 28 h
  social: 0.04, // ≈ 42 h
  vessie: 0.07, // ≈ 24 h
  divertissement: 0.045, // ≈ 37 h
  hygiene: 0.05, // ≈ 33 h
  energie: 0.055, // ≈ 30 h (le sommeil restaure)
};

export function initialNeeds(): Needs {
  return {
    faim: 80,
    social: 70,
    vessie: 80,
    divertissement: 70,
    hygiene: 80,
    energie: 90,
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

/** États de la barre (couleurs étape1) : vert ≥50, jaune ≥30, orange ≥15,
 *  rouge <15 — les4 bandes du cahier §2 (indépendant de needState, qui
 *  sert à l'indice replié et à la poignée). */
export type BarState = 'vert' | 'jaune' | 'orange' | 'rouge';

export function barState(v: number): BarState {
  if (v >= 50) return 'vert';
  if (v >= 30) return 'jaune';
  if (v >= 15) return 'orange';
  return 'rouge';
}

export type NeedState = 'vert' | 'jaune' | 'rouge';

/** Seuils de l'indice replié (4b) : vert ≥35, jaune ≥15, rouge <15 —
 *  tests inchangés (50/30/10). */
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

/** Moyenne des6 besoins (tous décroissants depuis l'étape1). */
export function coreNeedAverage(needs: Needs): number {
  let sum = 0;
  for (const k of NEED_KEYS) sum += needs[k];
  return sum / NEED_KEYS.length;
}
