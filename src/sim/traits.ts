/** Traits du Sim (M2, docs/04 §M2) : 3 par Sim, effets mesurables sur
 *  l'IA (seuils d'autonomie), la décroissance des besoins, les
 *  préférences d'action et l'humeur de personnalité. */

import type { NeedKey } from './needs';
import type { Emotion } from './mood';

export interface TraitDef {
  id: string;
  label: string;
  /** Décroissance de besoins × facteur (0.85 = plus lent, 1.15 = plus vite). */
  decay?: Partial<Record<NeedKey, number>>;
  /** Seuil d'autonomie : le Sim agit plus tôt pour ce besoin. */
  seuil?: Partial<Record<NeedKey, number>>;
  /** Préférence d'action : multiplicateur de score de l'IA. */
  biais?: Record<string, number>;
  /** Moodlet de personnalité (permanent, posé à la naissance). */
  humeur?: { emotion: Emotion; intensity: number };
  /** Bonus d'intensité de moodlet sur ces actions (sa humeur monte +1). */
  moodBonus?: Record<string, number>;
  /** true = trait RÉCOMPENSE (R2-2 boutique) : acheté en points de
   *  satisfaction, jamais tiré à la création. */
  reward?: boolean;
  /** Catégorie d'affichage du panneau Simology (cahier §18 étape4) :
   *  émotionnel | loisir | mode de vie | social. */
  cat?: 'emotionnel' | 'loisir' | 'modeDeVie' | 'social';
}

export const TRAITS: Record<string, TraitDef> = {
  actif: {
    id: 'actif',
    cat: 'modeDeVie',
    label: 'Actif',
    decay: { energie: 1.12 },
    humeur: { emotion: 'dynamique', intensity: 1 },
  },
  gourmand: {
    id: 'gourmand',
    cat: 'loisir',
    label: 'Gourmand',
    seuil: { faim: 58 },
    biais: { encas: 1.4 },
    moodBonus: { manger: 1, encas: 1 },
    humeur: { emotion: 'content', intensity: 1 },
  },
  propre: {
    id: 'propre',
    cat: 'modeDeVie',
    label: 'Propre',
    seuil: { hygiene: 67 },
    moodBonus: { seDoucher: 1 },
    humeur: { emotion: 'content', intensity: 1 },
  },
  paresseux: {
    id: 'paresseux',
    cat: 'modeDeVie',
    label: 'Paresseux',
    biais: { asseoir: 1.4 },
    moodBonus: { asseoir: 1 },
    humeur: { emotion: 'content', intensity: 1 },
  },
  sociable: {
    id: 'sociable',
    cat: 'social',
    label: 'Sociable',
    decay: { social: 1.35 },
    humeur: { emotion: 'joueux', intensity: 1 },
  },
  creatif: {
    id: 'creatif',
    cat: 'loisir',
    label: 'Créatif',
    humeur: { emotion: 'inspire', intensity: 2 },
  },
  dormeur: {
    id: 'dormeur',
    cat: 'modeDeVie',
    label: 'Dormeur',
    decay: { energie: 0.85 },
    biais: { sieste: 1.4 },
    moodBonus: { dormir: 1, sieste: 1 },
    humeur: { emotion: 'content', intensity: 1 },
  },
  nerveux: {
    id: 'nerveux',
    cat: 'emotionnel',
    label: 'Nerveux',
    decay: { vessie: 1.15 },
    seuil: { vessie: 65 },
    humeur: { emotion: 'tendu', intensity: 1 },
  },
  // — Traits RÉCOMPENSE (étape3, boutique Potions & Traits) : jamais dans
  // le tirage initial ; effets = décroissance (mécanique existante, prix
  // et rôles alignés sur les reward traits de Sims 4). —
  sansUrgence: {
    id: 'sansUrgence',
    cat: 'modeDeVie',
    label: 'Sans urgence',
    reward: true,
    decay: { vessie: 0.7 },
  },
  autonome: {
    id: 'autonome',
    cat: 'social',
    label: 'Autonome',
    reward: true,
    decay: { social: 0.7 },
  },
  immacule: {
    id: 'immacule',
    cat: 'modeDeVie',
    label: 'Immaculé',
    reward: true,
    decay: { hygiene: 0.65 },
  },
};

export const TRAIT_IDS: readonly string[] = Object.keys(TRAITS);

export function traitLabel(id: string): string {
  return TRAITS[id]?.label ?? id;
}

/** Trois traits distincts, tirés de façon déterministe par la graine
 *  (le CAS du joueur viendra en M3). */
export function pickTraits(seed: number): string[] {
  // Traits récompense (R2-2) exclus du tirage : ils s'achètent en boutique.
  const pool = TRAIT_IDS.filter((id) => !TRAITS[id]?.reward);
  let s = (Math.abs(Math.trunc(seed)) * 9301 + 49297) % 233280;
  for (let i = pool.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = s % (i + 1);
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, 3);
}
