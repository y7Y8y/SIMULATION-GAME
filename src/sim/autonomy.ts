/** Autonomie « fondation » (M1.5) : règles de seuil sur les besoins.
 *  Quand le Sim est inactif et qu'un besoin passe sous son seuil, il enclenche
 *  lui-même l'action correspondante — la règle du besoin le plus bas l'emporte.
 *  M2 remplacera ceci par l'IA utilitaire complète (docs/04 §M2). */

import type { NeedKey, Needs } from './needs';
import { findObjectType, type PlacedObject } from './objects';

export interface AutoRule {
  need: NeedKey;
  /** En dessous de cette valeur, la règle se déclenche. */
  threshold: number;
  typeId: string;
  actionId: string;
}

export const AUTO_RULES: readonly AutoRule[] = [
  { need: 'energie', threshold: 20, typeId: 'lit', actionId: 'dormir' },
  { need: 'vessie', threshold: 25, typeId: 'wc', actionId: 'toilettes' },
  { need: 'faim', threshold: 25, typeId: 'frigo', actionId: 'manger' },
  { need: 'hygiene', threshold: 20, typeId: 'douche', actionId: 'seDoucher' },
  { need: 'divertissement', threshold: 25, typeId: 'tv', actionId: 'tv' },
  { need: 'confort', threshold: 15, typeId: 'canape', actionId: 'asseoir' },
];

export interface AutoChoice {
  objectId: string;
  actionId: string;
}

/** Action à enclencher pour un Sim inactif, ou null (rien d'urgent).
 *  Parmi les besoins sous leur seuil, on choisit la valeur la plus basse. */
export function chooseAutoAction(
  needs: Needs,
  objects: readonly PlacedObject[],
): AutoChoice | null {
  let bestRule: AutoRule | null = null;
  let bestValue = Infinity;
  for (const rule of AUTO_RULES) {
    const v = needs[rule.need];
    if (v < rule.threshold && v < bestValue) {
      bestValue = v;
      bestRule = rule;
    }
  }
  if (!bestRule) return null;
  const rule = bestRule;
  const placed = objects.find(
    (o) =>
      o.typeId === rule.typeId &&
      findObjectType(o.typeId).actions.some((a) => a.id === rule.actionId),
  );
  if (!placed) return null; // objet manquant sur le lot : on ne fait rien
  return { objectId: placed.id, actionId: rule.actionId };
}
