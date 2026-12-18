/** Étape3 · Boutique de récompenses (cahier §2) : POTIONS (usage unique,
 *  répétables) et TRAITS (permanents). Prix et effets alignés sur Sims 4
 *  (recherche13/12 : potions d'humeur200 = moodlet « très » de3 h,
 *  Moodlet Solver500 = retire tous les négatifs, traits2000-3000).
 *
 *  Catalogue = données (F3) ; effets appliqués par `apply({buyReward})`
 *  dans state.ts. Helper pur testable : `rewardOwned`. */

import type { Emotion } from './mood';

export type RewardKind = 'potion' | 'trait';

export interface RewardDef {
  id: string;
  kind: RewardKind;
  label: string;
  /** Une ligne d'explication dans la feuille boutique. */
  desc: string;
  /** Clé de glyphe GLYPHS — jamais d'emoji (D18). */
  icon: string;
  /** Coût en points de satisfaction. */
  cout: number;
  /** kind = trait : id présent dans TRAITS (flag `reward: true`). */
  traitId?: string;
  /** kind = potion : humeur forcée (émotion, intensité, durée en minutes). */
  potion?: { emotion: Emotion; intensity: number; minutes: number };
  /** kind = potion : retire TOUS les moodlets négatifs (« débarras »). */
  purge?: true;
}

/** Catalogue étape3 — noms à nous (règle F7 : on reproduit les mécaniques,
 *  jamais les marques ou les intitulés TS4). */
export const REWARDS: RewardDef[] = [
  // — Potions (usage unique, toujours revendables). —
  {
    id: 'pw-joie',
    kind: 'potion',
    label: 'Potion de joie',
    desc: 'Humeur Content, très forte, pendant 3 heures',
    icon: 'potion',
    cout: 200,
    potion: { emotion: 'content', intensity: 4, minutes: 180 },
  },
  {
    id: 'pw-assurance',
    kind: 'potion',
    label: "Potion d'assurance",
    desc: 'Humeur Confiant, très forte, pendant 3 heures',
    icon: 'potion',
    cout: 200,
    potion: { emotion: 'confiant', intensity: 4, minutes: 180 },
  },
  {
    id: 'pw-elan',
    kind: 'potion',
    label: "Potion d'élan",
    desc: 'Humeur Dynamique, très forte, pendant 3 heures',
    icon: 'potion',
    cout: 200,
    potion: { emotion: 'dynamique', intensity: 4, minutes: 180 },
  },
  {
    id: 'pw-inspiration',
    kind: 'potion',
    label: "Potion d'inspiration",
    desc: 'Humeur Inspiré, très forte, pendant 3 heures',
    icon: 'potion',
    cout: 200,
    potion: { emotion: 'inspire', intensity: 4, minutes: 180 },
  },
  {
    id: 'pw-debarras',
    kind: 'potion',
    label: 'Potion de débarras',
    desc: 'Retire tous les moodlets négatifs',
    icon: 'potion',
    cout: 500,
    purge: true,
  },
  // — Traits récompense (permanents, jamais tirés à la création). —
  {
    id: 'rw-urgence',
    kind: 'trait',
    label: 'Sans urgence',
    desc: 'La vessie décroît 30 % moins vite',
    icon: 'wc',
    cout: 2000,
    traitId: 'sansUrgence',
  },
  {
    id: 'rw-autonome',
    kind: 'trait',
    label: 'Autonome',
    desc: 'Le besoin social décroît 30 % moins vite',
    icon: 'chat',
    cout: 2000,
    traitId: 'autonome',
  },
  {
    id: 'rw-immacule',
    kind: 'trait',
    label: 'Immaculé',
    desc: "L'hygiène décroît 35 % moins vite",
    icon: 'douche',
    cout: 3000,
    traitId: 'immacule',
  },
];

/** Cette récompense est-elle déjà acquise ? (trait = dans les traits du
 *  Sim ; les potions sont à usage unique : toujours revendables). */
export function rewardOwned(r: RewardDef, traits: readonly string[]): boolean {
  if (r.kind === 'trait') return !!r.traitId && traits.includes(r.traitId);
  return false;
}
