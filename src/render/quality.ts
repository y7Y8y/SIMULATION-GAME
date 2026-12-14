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
  // M1.5 : les ombres sont ACTIVÉES sur mobile (recette allégée côté renderer :
  // 1024, frustum serré, mise à jour à la demande — docs/05 D10).
  if (isCoarse || dpr >= 3) {
    return { tier: 'moyenne', pixelRatioCap: 1.5, shadows: true };
  }
  if (dpr >= 2) {
    return { tier: 'haute', pixelRatioCap: 2, shadows: true };
  }
  return { tier: 'basse', pixelRatioCap: 1, shadows: false };
}
