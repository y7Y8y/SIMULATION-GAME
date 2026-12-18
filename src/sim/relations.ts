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

/** Familles d'interactions — carte sociale :5 onglets d'icônes distinctes
 *  dans l'ordre du cahier (Amical, Drôle, Romantique, Méchant, Farces). */
export type SocialCategorie = 'amical' | 'drole' | 'romantique' | 'mechant' | 'farces';

export const CATEGORIES: readonly { id: SocialCategorie; label: string; icon: string }[] = [
  { id: 'amical', label: 'Amical', icon: 'chat' },
  { id: 'drole', label: 'Drôle', icon: 'rire' },
  { id: 'romantique', label: 'Romantique', icon: 'coeur' },
  { id: 'mechant', label: 'Méchant', icon: 'rage' },
  { id: 'farces', label: 'Farces', icon: 'farce' },
];

/** Onglet verrouillé tant que la relation n'atteint pas le palier indiqué
 *  (Romantique = ami, Farces = connaissance) — retour : palier requis. */
export function categorieDebloquee(
  cat: SocialCategorie,
  rel: Relationship | undefined,
): string | null {
  const r = rel ?? { amitie: 0, romance: 0 };
  if (cat === 'romantique') return r.amitie >= 30 || r.romance >= 30 ? null : 'ami';
  if (cat === 'farces') return r.amitie >= 10 || r.romance >= 10 ? null : 'connaissance';
  return null;
}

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

/**20 interactions : chaque onglet débloqué offre3 gestes ouverts +1 en
 *  cadenas (palier requis affiché dans une bulle au tap). Libellés maison —
 *  jamais de nom TS4 (F7). */
export const SOCIAL_ACTIONS: SocialAction[] = [
  // — Amical (ouvert) —
  { id: 'discuter', label: 'Discuter', icon: 'chat', categorie: 'amical', duree: 25, amitie: 6, romance: 0, mood: { emotion: 'bien', intensity: 2 } },
  { id: 'encourager', label: 'Encourager', icon: 'etoile', categorie: 'amical', duree: 15, amitie: 8, romance: 0, mood: { emotion: 'confiant', intensity: 2 } },
  { id: 'serrerLaMain', label: 'Serrer la main', icon: 'social', categorie: 'amical', duree: 5, amitie: 4, romance: 0, mood: { emotion: 'bien', intensity: 1 } },
  { id: 'complimenter', label: 'Complimenter', icon: 'etoile', categorie: 'amical', duree: 15, amitie: 10, romance: 4, mood: { emotion: 'confiant', intensity: 3 } },
  // — Drôle (ouvert) —
  { id: 'plaisanter', label: 'Plaisanter', icon: 'rire', categorie: 'drole', duree: 20, amitie: 8, romance: 2, mood: { emotion: 'joueux', intensity: 3 } },
  { id: 'raconterBlague', label: 'Raconter une blague', icon: 'rire', categorie: 'drole', duree: 15, amitie: 7, romance: 1, mood: { emotion: 'joueux', intensity: 3 } },
  { id: 'imiterAmi', label: 'Imiter un ami', icon: 'chat', categorie: 'drole', duree: 10, amitie: 6, romance: 0, mood: { emotion: 'joueux', intensity: 2 } },
  { id: 'danserRidicule', label: 'Danser ridicule', icon: 'rire', categorie: 'drole', duree: 15, amitie: 9, romance: 2, mood: { emotion: 'joueux', intensity: 3 } },
  // — Romantique (onglet « ami ») —
  { id: 'caliner', label: 'Câliner', icon: 'coeur', categorie: 'romantique', duree: 15, amitie: 5, romance: 12, mood: { emotion: 'content', intensity: 4 } },
  { id: 'motDoux', label: 'Dire un mot doux', icon: 'coeur', categorie: 'romantique', duree: 10, amitie: 4, romance: 9, mood: { emotion: 'content', intensity: 3 } },
  { id: 'clinDoeil', label: 'Faire un clin d\'œil', icon: 'etoile', categorie: 'romantique', duree: 5, amitie: 2, romance: 7, mood: { emotion: 'seducteur', intensity: 2 } },
  { id: 'embrasser', label: 'Embrasser', icon: 'coeur', categorie: 'romantique', duree: 10, amitie: 6, romance: 16, mood: { emotion: 'content', intensity: 4 } },
  // — Méchant (ouvert) —
  { id: 'seDisputer', label: 'Se disputer', icon: 'rage', categorie: 'mechant', duree: 20, amitie: -14, romance: -6, mood: { emotion: 'colere', intensity: 4 } },
  { id: 'insulter', label: 'Insulter', icon: 'rage', categorie: 'mechant', duree: 10, amitie: -12, romance: -4, mood: { emotion: 'colere', intensity: 3 } },
  { id: 'derision', label: 'Tourner en dérision', icon: 'rire', categorie: 'mechant', duree: 15, amitie: -9, romance: -3, mood: { emotion: 'gene', intensity: 2 } },
  { id: 'menacer', label: 'Menacer', icon: 'rage', categorie: 'mechant', duree: 10, amitie: -16, romance: -6, mood: { emotion: 'colere', intensity: 4 } },
  // — Farces (onglet « connaissance ») —
  { id: 'petter', label: 'Péter', icon: 'farce', categorie: 'farces', duree: 5, amitie: 2, romance: 0, mood: { emotion: 'joueux', intensity: 2 } },
  { id: 'effrayer', label: 'Effrayer', icon: 'farce', categorie: 'farces', duree: 5, amitie: -4, romance: -1, mood: { emotion: 'joueux', intensity: 2 } },
  { id: 'tirerLaChaise', label: 'Tirer la chaise', icon: 'farce', categorie: 'farces', duree: 5, amitie: -5, romance: 0, mood: { emotion: 'joueux', intensity: 2 } },
  { id: 'poissonChaise', label: 'Poisson sur la chaise', icon: 'farce', categorie: 'farces', duree: 10, amitie: -6, romance: -1, mood: { emotion: 'joueux', intensity: 3 } },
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
  const r = rel ?? { amitie: 0, romance: 0 };
  if (actionId === 'complimenter') return palier(rel) === 'inconnu' ? 'connaissance' : null;
  if (actionId === 'caliner') return r.amitie >= 30 || r.romance >= 30 ? null : 'ami';
  if (actionId === 'danserRidicule' || actionId === 'menacer' || actionId === 'poissonChaise') {
    return r.amitie >= 30 || r.romance >= 30 ? null : 'ami';
  }
  if (actionId === 'embrasser') {
    return r.amitie >= 60 || r.romance >= 70 ? null : 'ami proche';
  }
  return null; // ouvertes par défaut (3 par onglet débloqué)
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
