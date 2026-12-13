/** Détection du niveau de qualité au démarrage (docs/03 §7, docs/02 §3).
 *  Résultat : plafond de pixel ratio + ombres on/off. */

export type QualityTier = 'basse' | 'moyenne' | 'haute';

export interface QualitySettings {
  tier: QualityTier;
  pixelRatioCap: number;
  shadows: boolean;
}

export function detectQuality(): QualitySettings {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const isCoarse =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches === true;

  // Heuristique simple : écran très dense + pointeur tactile = mobile.
  if (isCoarse || dpr >= 3) {
    return { tier: 'moyenne', pixelRatioCap: 1.5, shadows: false };
  }
  if (dpr >= 2) {
    return { tier: 'haute', pixelRatioCap: 2, shadows: true };
  }
  return { tier: 'basse', pixelRatioCap: 1, shadows: false };
}
