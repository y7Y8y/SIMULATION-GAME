/** R1 · Social vivant (roadmap §4) : relations entre Sims, interactions,
 *  paliers. Tout est déterministe (traits + émotion de l'acteur) pour être
 *  testable sans RNG. */

import type { Emotion } from './mood';

/** Jauge de paire : deux axes, bornés à l'application (state.ts). */
export interface Relationship {
  amitie: number; // −100 à 100
  romance: number; // −100 à 100
}

export type Palier = 'inconnu' | 'connaissance' | 'ennemi' | 'ami' | 'ami proche' | 'partenaire';

/** Clé de paire indépendante de l'ordre (invariant de symétrie). */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function getRelation(
  map: Readonly<Record<string, Relationship>>,
  a: string,
  b: string,
): Relationship | undefined {
  return map[pairKey(a, b)];
}

/** Palier d'une relation (l'absence d'entrée = inconnu). */
export function palier(r: Relationship | undefined): Palier {
  if (!r) return 'inconnu';
  if (r.romance >= 70) return 'partenaire';
  if (r.amitie <= -60) return 'ennemi';
  if (r.amitie >= 60) return 'ami proche';
  if (r.amitie >= 30) return 'ami';
  return 'connaissance';
}

/** Familles d'interactions (TS4 : amical / drôle / romantique / méchant). */
export type SocialCategorie = 'amical' | 'drole' | 'romantique' | 'mechant';

export const CATEGORIES: readonly { id: SocialCategorie; label: string; icon: string }[] = [
  { id: 'amical', label: 'Amical', icon: 'chat' },
  { id: 'drole', label: 'Drôle', icon: 'rire' },
  { id: 'romantique', label: 'Romantique', icon: 'coeur' },
  { id: 'mechant', label: 'Méchant', icon: 'fleches' },
];

/** Interaction sociale : durée en minutes de jeu, effets sur la paire. */
export interface SocialAction {
  id: string;
  label: string;
  /** Clé de glyphe (GLYPHS) — jamais un emoji. */
  icon: string;
  categorie: SocialCategorie;
  duree: number;
  amitie: number;
  romance: number;
  /** Moodlet laissé aux deux participants (l'acteur d'un cran moins). */
  mood: { emotion: Emotion; intensity: number };
}

export const SOCIAL_ACTIONS: SocialAction[] = [
  { id: 'discuter', label: 'Discuter', icon: 'chat', categorie: 'amical', duree: 25, amitie: 6, romance: 0, mood: { emotion: 'bien', intensity: 2 } },
  { id: 'complimenter', label: 'Complimenter', icon: 'etoile', categorie: 'amical', duree: 15, amitie: 10, romance: 4, mood: { emotion: 'confiant', intensity: 3 } },
  { id: 'plaisanter', label: 'Plaisanter', icon: 'rire', categorie: 'drole', duree: 20, amitie: 8, romance: 2, mood: { emotion: 'joueux', intensity: 3 } },
  { id: 'caliner', label: 'Câliner', icon: 'coeur', categorie: 'romantique', duree: 15, amitie: 5, romance: 12, mood: { emotion: 'content', intensity: 4 } },
  { id: 'seDisputer', label: 'Se disputer', icon: 'fleches', categorie: 'mechant', duree: 20, amitie: -14, romance: -6, mood: { emotion: 'colere', intensity: 4 } },
];

/** Émotions positives : un Sim joyeux rehausse ceux qu'il approche. */
export const EMOTIONS_POSITIVES: readonly Emotion[] = [
  'bien',
  'content',
  'confiant',
  'dynamique',
  'inspire',
  'joueux',
  'seducteur',
];
const POSITIVES: ReadonlySet<Emotion> = new Set<Emotion>([
  'bien',
  'content',
  'confiant',
  'dynamique',
  'inspire',
  'joueux',
  'seducteur',
]);

/** Déblocage par palier (§1 : « les relations débloquent de nouvelles
 *  interactions »). Retourne null = ouvert, sinon le palier requis. */
export function actionDebloquee(actionId: string, rel: Relationship | undefined): string | null {
  if (actionId === 'complimenter') return palier(rel) === 'inconnu' ? 'connaissance' : null;
  if (actionId === 'caliner') {
    const r = rel ?? { amitie: 0, romance: 0 };
    return r.amitie >= 30 || r.romance >= 30 ? null : 'ami';
  }
  return null; // discuter, plaisanter, se disputer : toujours ouverts
}

/** Émotions négatives : la cible de mauvaise humeur encaisse moins bien. */
const NEGATIVES: ReadonlySet<Emotion> = new Set<Emotion>(['colere', 'triste', 'tendu', 'malaise']);

/** Issue pondérée (déterministe) : traits + humeur de l'ACTEUR, puis
 *  réception par la CIBLE (« une réaction qui dépend de l'humeur et des
 *  traits de l'autre Sim » — retour joueur). */
export function socialDelta(
  action: SocialAction,
  traits: readonly string[],
  emotion: Emotion,
  cibleTraits?: readonly string[],
  cibleEmotion?: Emotion,
): { amitie: number; romance: number } {
  let mA = 1;
  let mR = 1;
  if (traits.includes('sociable')) {
    if (action.amitie > 0) mA *= 1.4;
    if (action.romance > 0) mR *= 1.4;
  }
  if (action.amitie > 0 && POSITIVES.has(emotion)) mA *= 1.2;
  if (action.amitie < 0 && (emotion === 'colere' || emotion === 'tendu')) mA *= 1.3;
  // Réception par l'autre : de mauvaise humeur = ça passe moins ; de bonne
  // humeur = ça prend mieux ; Sociable reçoit tout bien ; Nerveux s'fâche.
  if (cibleEmotion && action.amitie > 0) {
    if (NEGATIVES.has(cibleEmotion)) mA *= 0.7;
    else if (POSITIVES.has(cibleEmotion)) mA *= 1.15;
  }
  if (cibleTraits?.includes('sociable') && action.amitie > 0) mA *= 1.2;
  if (cibleTraits?.includes('nerveux') && action.amitie < 0) mA *= 1.3;
  return { amitie: Math.round(action.amitie * mA), romance: Math.round(action.romance * mR) };
}
