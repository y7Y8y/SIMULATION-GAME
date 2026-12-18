/** R2-2 · Boutique de récompenses (roadmap §5) : les points de
 *  satisfaction s'échangent contre des TRAITS ou des OBJETS.
 *
 *  Catalogue = données (F3) ; effets appliqués par `apply({buyReward})`
 *  dans state.ts. Helpers purs (testables hors boucle, aucun accès à
 *  GameState) : `emplacementLibre` et `rewardOwned`. */

import { OBJECT_TYPES, type PlacedObject } from './objects';

export type RewardKind = 'trait' | 'objet';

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
  /** kind = objet : typeId présent dans OBJECT_TYPES + emplacement. */
  typeId?: string;
  /** Emplacement d'achat : centre de l'objet + point d'usage. */
  place?: { x: number; z: number; useX: number; useZ: number };
}

/** Catalogue R2-2 — noms à nous (règle F7 : on reproduit les mécaniques,
 *  jamais les marques). Les objets utilisent des typeIds DÉJÀ dessinés. */
export const REWARDS: RewardDef[] = [
  {
    id: 'rw-plante',
    kind: 'objet',
    label: 'Plante verte',
    desc: '+18 de décor pour la pièce',
    icon: 'plante',
    cout: 25,
    typeId: 'plante',
    place: { x: -7.1, z: -5.6, useX: -7.1, useZ: -5.6 },
  },
  {
    id: 'rw-reverbere',
    kind: 'objet',
    label: 'Réverbère',
    desc: '+6 de décor, le jardin reste éclairé',
    icon: 'eclair',
    cout: 30,
    typeId: 'reverbere',
    place: { x: 0.5, z: 7, useX: 0.5, useZ: 7 },
  },
  {
    id: 'rw-banc',
    kind: 'objet',
    label: 'Banc de jardin',
    desc: "S'asseoir dehors : confort + divertissement",
    icon: 'chaise',
    cout: 40,
    typeId: 'banc',
    place: { x: 7.5, z: 0.5, useX: 7.5, useZ: 1.5 },
  },
  {
    id: 'rw-zen',
    kind: 'trait',
    label: 'Esprit zen',
    desc: 'Humeur permanente : bien +2, social moins pressant',
    icon: 'plante',
    cout: 75,
    traitId: 'zen',
  },
  {
    id: 'rw-etoile',
    kind: 'trait',
    label: 'Étoile montante',
    desc: 'Humeur permanente : confiant +2',
    icon: 'etoile',
    cout: 75,
    traitId: 'etoile',
  },
];

/** L'objet occupe-t-il déjà une empreinte qui recoupe `place` ? (marge
 *  de15 cm : deux récompenses ne peuvent jamais se chevaucher.) */
export function emplacementLibre(
  objects: readonly PlacedObject[],
  r: RewardDef,
): boolean {
  if (!r.place || !r.typeId) return false;
  const t = OBJECT_TYPES[r.typeId];
  if (!t) return false;
  const m = 0.15;
  const x1 = r.place.x - t.w / 2 - m;
  const x2 = r.place.x + t.w / 2 + m;
  const z1 = r.place.z - t.d / 2 - m;
  const z2 = r.place.z + t.d / 2 + m;
  for (const o of objects) {
    const ot = OBJECT_TYPES[o.typeId];
    if (!ot) continue;
    const ox1 = o.x - ot.w / 2;
    const ox2 = o.x + ot.w / 2;
    const oz1 = o.z - ot.d / 2;
    const oz2 = o.z + ot.d / 2;
    if (x1 < ox2 && x2 > ox1 && z1 < oz2 && z2 > oz1) return false;
  }
  return true;
}

/** Cette récompense est-elle déjà acquise ? (trait = dans les traits du
 *  Sim ; objet = une instance `rw-{id}-…` posée sur le lot.) */
export function rewardOwned(
  r: RewardDef,
  traits: readonly string[],
  objects: readonly PlacedObject[],
): boolean {
  if (r.kind === 'trait') return !!r.traitId && traits.includes(r.traitId);
  return objects.some((o) => o.id.startsWith(`rw-${r.id}-`));
}
