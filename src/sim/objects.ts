/** Catalogue d'objets du lot — source unique pour la simulation (collision,
 *  actions) ET pour le rendu (meshes). Le contenu est des données, pas du code
 *  (docs/03 §1). */

import type { NeedKey } from './needs';

export interface ActionDef {
  id: string;
  label: string;
  /** Icône emoji (feuille d'actions, ligne d'action). */
  /** Clé de glyphe dessiné (GLYPHS du HUD) — jamais d'emoji. */
  icon?: string;
  /** Durée en minutes de jeu. */
  durationMin: number;
  /** Gain TOTAL réparti sur la durée (points de besoin). */
  effects: Partial<Record<NeedKey, number>>;
}

export interface ObjectType {
  typeId: string;
  label: string;
  /** Emprise au sol (unités). */
  w: number;
  d: number;
  /** Bloque le passage ? */
  solid: boolean;
  /** Intérieur de maison (caché sous le toit, tap seulement en coupe). */
  inside: boolean;
  actions: ActionDef[];
}

export interface PlacedObject {
  id: string;
  typeId: string;
  x: number;
  z: number;
  rot?: number;
  /** Point où le Sim se place pour utiliser l'objet (doit être dégagé). */
  use: { x: number; z: number };
}

/** Maison : rectangle extérieur + porte (le centre est rempli de murs périphériques). */
export const HOUSE = {
  x1: -9.6,
  z1: -7.6,
  x2: -2.4,
  z2: -2.4,
  wall: 0.2,
  /** Ouverture de porte (front = z2) — centrée sur les cellules −6.25/−5.75
   *  pour que le corps du Sim (rayon 0.34) passe DANS le cadre de porte
   *  (ouverture du mesh : −6.67..−5.33) et non à travers le mur. */
  doorX1: -6.5,
  doorX2: -5.5,
};

/** Hauteur de la dalle (fondation + sol intérieur + perron) : le sol fini
 *  intérieur affleure la dalle — les meubles dedans sont calés dessus. */
export const FLOOR_H = 0.28;

/** Emprise du sol surélevé (dalle de la maison + perron d'entrée). */
export const FLOOR_RECTS: ReadonlyArray<{ x1: number; z1: number; x2: number; z2: number }> = [
  { x1: -9.75, z1: -7.75, x2: -2.25, z2: -2.25 },
  { x1: -7.05, z1: -2.25, x2: -4.95, z2: -1.2 },
];

/** true si (x, z) est sur le sol surélevé (hauteur FLOOR_H). */
export function isOnFloor(x: number, z: number): boolean {
  for (const r of FLOOR_RECTS) {
    if (x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2) return true;
  }
  return false;
}

export const OBJECT_TYPES: Record<string, ObjectType> = {
  frigo: {
    typeId: 'frigo',
    label: 'Réfrigérateur',
    w: 0.95,
    d: 0.95,
    solid: true,
    inside: true,
    actions: [
      { id: 'manger', label: 'Manger', icon: 'repas', durationMin: 30, effects: { faim: 45 } },
      { id: 'encas', label: 'Prendre un encas', icon: 'encas', durationMin: 10, effects: { faim: 18 } },
    ],
  },
  lit: {
    typeId: 'lit',
    label: 'Lit',
    w: 1.6,
    d: 1.9,
    solid: true,
    inside: true,
    actions: [
      { id: 'dormir', label: 'Dormir', icon: 'lit', durationMin: 420, effects: { energie: 100, confort: 25 } },
      { id: 'sieste', label: 'Faire une sieste', icon: 'lit', durationMin: 120, effects: { energie: 45 } },
    ],
  },
  douche: {
    typeId: 'douche',
    label: 'Douche',
    w: 1.25,
    d: 1.15,
    solid: true,
    inside: true,
    actions: [
      { id: 'seDoucher', label: 'Se doucher', icon: 'douche', durationMin: 25, effects: { hygiene: 90, confort: 8 } },
    ],
  },
  wc: {
    typeId: 'wc',
    label: 'Toilettes',
    w: 0.85,
    d: 0.8,
    solid: true,
    inside: true,
    actions: [{ id: 'toilettes', label: 'Aller aux toilettes', icon: 'wc', durationMin: 6, effects: { vessie: 100 } }],
  },
  tv: {
    typeId: 'tv',
    label: 'Télévision',
    w: 1.4,
    d: 0.45,
    solid: true,
    inside: true,
    actions: [
      { id: 'tv', label: 'Regarder la télé', icon: 'tv', durationMin: 90, effects: { divertissement: 65, confort: 5 } },
    ],
  },
  canape: {
    typeId: 'canape',
    label: 'Canapé',
    w: 1.9,
    d: 0.85,
    solid: true,
    inside: true,
    actions: [
      { id: 'asseoir', label: "S'asseoir", icon: 'chaise', durationMin: 45, effects: { confort: 45, divertissement: 10 } },
    ],
  },
  banc: {
    typeId: 'banc',
    label: 'Banc',
    w: 1.7,
    d: 0.6,
    solid: true,
    inside: false,
    actions: [
      { id: 'asseoir', label: "S'asseoir", icon: 'chaise', durationMin: 45, effects: { confort: 40, divertissement: 8 } },
    ],
  },
  // Décor bloquant (pas d'action)
  arbre: { typeId: 'arbre', label: 'Arbre', w: 0.9, d: 0.9, solid: true, inside: false, actions: [] },
  rocher: { typeId: 'rocher', label: 'Rocher', w: 1.0, d: 1.0, solid: true, inside: false, actions: [] },
  reverbere: { typeId: 'reverbere', label: 'Réverbère', w: 0.5, d: 0.5, solid: true, inside: false, actions: [] },
  boite: { typeId: 'boite', label: 'Boîte aux lettres', w: 0.5, d: 0.5, solid: true, inside: false, actions: [] },
  planDeTravail: { typeId: 'planDeTravail', label: 'Plan de travail', w: 1.1, d: 0.6, solid: true, inside: true, actions: [] },
  plante: { typeId: 'plante', label: 'Plante verte', w: 0.55, d: 0.55, solid: true, inside: true, actions: [] },
  poubelle: { typeId: 'poubelle', label: 'Poubelle', w: 0.65, d: 0.6, solid: true, inside: false, actions: [] },
};

/** Placement initial du lot (M1). Les coordonnées d'usage sont vérifiées par
 *  tests : un chemin doit exister jusqu'à chaque point d'usage (tests/nav). */
export const DEFAULT_OBJECTS: PlacedObject[] = [
  // — Intérieur de la maison —
  { id: 'o-lit', typeId: 'lit', x: -8.5, z: -6.4, use: { x: -8.5, z: -4.9 } },
  { id: 'o-frigo', typeId: 'frigo', x: -3.3, z: -6.9, use: { x: -3.3, z: -6.0 } },
  { id: 'o-tv', typeId: 'tv', x: -6.0, z: -7.1, use: { x: -6.6, z: -6.2 } },
  { id: 'o-douche', typeId: 'douche', x: -8.75, z: -3.35, use: { x: -7.7, z: -3.35 } },
  // Le wc : réservoir tourné vers le mur est (rot −π/2), usage devant (ouest).
  // Position d'origine conservée : le layout de la pièce est calé sur les
  // corridors de navigation (tout déplacement scelle une allée — testé).
  { id: 'o-wc', typeId: 'wc', x: -3.35, z: -3.4, rot: -Math.PI / 2, use: { x: -4.4, z: -3.4 } },
  { id: 'o-canape', typeId: 'canape', x: -4.9, z: -5.7, use: { x: -4.9, z: -4.7 } },
  // — Extérieur —
  // Le point d'usage est DEVANT le banc (face = direction locale −z), jamais
  // derrière le dossier — le Sim s'assoit sur l'assise, pas dans le dos.
  { id: 'o-banc', typeId: 'banc', x: 4.8, z: 9.6, rot: -2.35, use: { x: 5.5, z: 10.3 } },
  { id: 'o-lampadaire', typeId: 'reverbere', x: 2.7, z: 14.6, use: { x: 2.7, z: 13.6 } },
  { id: 'o-boite', typeId: 'boite', x: -2.7, z: 14.9, use: { x: -2.7, z: 13.9 } },
  { id: 'o-poubelle', typeId: 'poubelle', x: -1.75, z: -6, use: { x: -1, z: -6 } },
  // — Décor intérieur (bloquant, sans action) —
  { id: 'o-plan', typeId: 'planDeTravail', x: -4.6, z: -7, use: { x: -4.6, z: -6 } },
  { id: 'o-plante', typeId: 'plante', x: -9, z: -4.5, use: { x: -8.4, z: -4.5 } },
  // — Arbres (blocage) —
  { id: 'o-arbre-1', typeId: 'arbre', x: 10, z: -10, use: { x: 10, z: -9 } },
  { id: 'o-arbre-2', typeId: 'arbre', x: 12.5, z: 8, use: { x: 12.5, z: 9 } },
  { id: 'o-arbre-3', typeId: 'arbre', x: -12.5, z: 9.5, use: { x: -12.5, z: 10.5 } },
  { id: 'o-arbre-4', typeId: 'arbre', x: -2.5, z: 13, use: { x: -2.5, z: 12 } },
  { id: 'o-arbre-5', typeId: 'arbre', x: 13.5, z: -4, use: { x: 12.5, z: -4 } },
  { id: 'o-arbre-6', typeId: 'arbre', x: -13, z: -12.5, use: { x: -12, z: -12.5 } },
  { id: 'o-arbre-7', typeId: 'arbre', x: 7.5, z: 12.5, use: { x: 7.5, z: 11.5 } },
  { id: 'o-arbre-8', typeId: 'arbre', x: -10.5, z: 13.5, use: { x: -10.5, z: 12.5 } },
  // — Rochers —
  { id: 'o-rocher-1', typeId: 'rocher', x: 6.4, z: 13.4, use: { x: 6.4, z: 12.4 } },
  { id: 'o-rocher-2', typeId: 'rocher', x: -13.6, z: -12.8, use: { x: -12.6, z: -12.8 } },
  { id: 'o-rocher-3', typeId: 'rocher', x: 14.2, z: -13.5, use: { x: 13.2, z: -13.5 } },
];

export function findObjectType(typeId: string): ObjectType {
  const t = OBJECT_TYPES[typeId];
  if (!t) throw new Error(`Type d'objet inconnu : ${typeId}`);
  return t;
}

export function findPlaced(objects: readonly PlacedObject[], id: string): PlacedObject | undefined {
  return objects.find((o) => o.id === id);
}
