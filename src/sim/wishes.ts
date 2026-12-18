/** R2 · Souhaits (roadmap §5) :3 à4 souhaits actifs, générés selon les
 *  traits, l'humeur, les objets présents et les relations ; leur réalisation
 *  rapporte des points de satisfaction (la boutique vient en R2-2).
 *
 *  Tout est fonction PURE : le contexte (objets, autres Sims + relation,
 *  horloge) est passé en argument. Aucun import de state.ts (types
 *  uniquement) → pas de cycle, et chaque règle se teste hors boucle. */

import { NEED_KEYS, type NeedKey } from './needs';
import { OBJECT_TYPES, type PlacedObject } from './objects';
import type { Emotion } from './mood';
import type { SimState } from './state';

export interface Wish {
  /** Clé stable : `action:{actionId}` | `need:{besoin}` | `social:{actionId}`. */
  id: string;
  /** Libellé affiché (impératif court, façon TS4). */
  label: string;
  /** Clé de glyphe GLYPHS — jamais d'emoji (D18). */
  icon: string;
  kind: 'action' | 'need' | 'social';
  /** action : actionId d'objet ; need : NeedKey ; social : actionId social. */
  target: string;
}

/** Nombre de souhaits actifs simultanés : toujours 3 (cahier §2 étape2 —
 *  le quatrième souhait et le mode dédié ont été supprimés). */
export const WISH_MIN = 3;
export const WISH_MAX = 3;
/** Points de satisfaction accordés par un souhait réalisé. */
export const WISH_POINTS = 25;
/** Seuil d'accomplissement d'un souhait de besoin (pour cent). */
export const WISH_NEED_TARGET = 85;

export interface WishCtx {
  /** Objets posés sur le lot — un souhait d'action exige l'objet présent. */
  objects: readonly PlacedObject[];
  /** Autres Sims : nom pour les libellés, relation pour la pondération. */
  others: readonly { id: string; nom: string; amitie: number; romance: number }[];
  /** Variété déterministe : horloge de jeu (jour + minute du jour). */
  clock: { day: number; minuteOfDay: number };
}

interface Cand extends Wish {
  score: number;
}

/** Besoin → souhait d'action (l'objet doit exister sur le lot). */
const BESOIN_ACTION: Partial<
  Record<NeedKey, { actionId: string; label: string; icon: string }>
> = {
  faim: { actionId: 'manger', label: 'Manger un vrai repas', icon: 'repas' },
  vessie: { actionId: 'toilettes', label: 'Aller aux toilettes', icon: 'wc' },
  energie: { actionId: 'dormir', label: 'Faire une bonne nuit', icon: 'lit' },
  divertissement: { actionId: 'tv', label: 'Se détendre devant la télé', icon: 'tv' },
  hygiene: { actionId: 'seDoucher', label: 'Se doucher', icon: 'douche' },
};

/** Souhaits de besoin (seuil85 %) — filet toujours éligible. */
const BESOIN_WISH: Record<NeedKey, { label: string; icon: string }> = {
  faim: { label: 'Ne plus avoir faim', icon: 'repas' },
  vessie: { label: 'Soulager sa vessie', icon: 'wc' },
  energie: { label: 'Être reposé', icon: 'eclair' },
  social: { label: 'Se sentir connecté', icon: 'chat' },
  divertissement: { label: "S'amuser un peu", icon: 'tv' },
  hygiene: { label: 'Être parfaitement propre', icon: 'douche' },
};

/** Libellés des candidats d'action hors « besoin faible » (traits/humeur). */
const ACTION_WISH: Record<string, { label: string; icon: string }> = {
  manger: { label: 'Manger un vrai repas', icon: 'repas' },
  encas: { label: 'Prendre un encas', icon: 'encas' },
  dormir: { label: 'Faire une bonne nuit', icon: 'lit' },
  seDoucher: { label: 'Se doucher', icon: 'douche' },
  toilettes: { label: 'Aller aux toilettes', icon: 'wc' },
  tv: { label: 'Se détendre devant la télé', icon: 'tv' },
  asseoir: { label: "S'asseoir au calme", icon: 'chaise' },
};

/** Libellés des candidats sociaux (le nom de la cible est ajouté). */
const SOCIAL_WISH: Record<string, { icon: string }> = {
  discuter: { icon: 'chat' },
  plaisanter: { icon: 'rire' },
  caliner: { icon: 'coeur' },
};

/** Traits → coups de pouce (« généré selon les traits »). */
const TRAIT_BOOST: Record<string, string[]> = {
  gourmand: ['action:encas'],
  propre: ['action:seDoucher'],
  dormeur: ['action:dormir'],
  paresseux: ['action:asseoir'],
  sociable: ['social:discuter'],
  nerveux: ['action:tv'],
};

/** Humeur → coups de pouce (« généré selon l'humeur »). */
function emotionBoost(e: Emotion): string[] {
  if (e === 'colere' || e === 'tendu' || e === 'malaise') return ['action:tv'];
  if (e === 'triste') return ['social:discuter'];
  if (e === 'ennuyeux') return ['action:tv', 'action:dormir'];
  if (e === 'joueux' || e === 'seducteur') return ['social:plaisanter'];
  return [];
}

/** L'objet portant cette action est-il posé sur le lot ? */
function objetPresent(objects: readonly PlacedObject[], actionId: string): boolean {
  return objects.some((o) => OBJECT_TYPES[o.typeId]?.actions.some((a) => a.id === actionId));
}

/** Construit le candidat décrivant un id (`action:x` / `social:x`), ou null. */
function candidat(id: string, ctx: WishCtx): Wish | null {
  const [kind, target] = id.split(':') as [string, string | undefined];
  if (!target) return null;
  if (kind === 'action') {
    const w = ACTION_WISH[target];
    if (!w || !objetPresent(ctx.objects, target)) return null;
    return { id, label: w.label, icon: w.icon, kind: 'action', target };
  }
  if (kind === 'social') {
    const w = SOCIAL_WISH[target];
    if (!w || ctx.others.length === 0) return null;
    // Libellé avec la meilleure relation du foyer.
    const autre = [...ctx.others].sort((a, b) => b.amitie - a.amitie)[0]!;
    const verbe =
      target === 'discuter' ? 'Discuter' : target === 'plaisanter' ? 'Faire rire' : 'Être câlin';
    return { id, label: `${verbe} avec ${autre.nom}`, icon: w.icon, kind: 'social', target };
  }
  return null;
}

/** Hash déterministe (variété horaire sans RNG d'état). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Génère la liste d'un souhait (≤ WISH_MAX), hors `exclude`.
 *  Déterministe : mêmes entrées → mêmes souhaits (variété portée par
 *  l'horloge de jeu, jamais par Math.random). */
export function generateWishes(
  sim: Pick<SimState, 'besoins' | 'traits' | 'emotion'>,
  ctx: WishCtx,
  exclude: ReadonlySet<string> = new Set(),
): Wish[] {
  const cands: Cand[] = [];
  const add = (w: Wish | null, score: number): void => {
    if (!w || exclude.has(w.id) || cands.some((c) => c.id === w.id)) return;
    cands.push({ ...w, score });
  };

  //1. Besoins faibles → souhait d'action (objets présents requis).
  for (const key of NEED_KEYS) {
    const v = sim.besoins[key];
    const a = BESOIN_ACTION[key];
    if (a && v < 70) add(candidat(`action:${a.actionId}`, ctx), 60 + (70 - v));
  }
  //2. Traits → candidats favoris.
  for (const t of sim.traits) {
    for (const id of TRAIT_BOOST[t] ?? []) add(candidat(id, ctx), 55);
  }
  //3. Humeur → coups de pouce.
  for (const id of emotionBoost(sim.emotion)) add(candidat(id, ctx), 45);
  //4. Relations : social toujours proposé si un autre Sim existe ; le
  //  deuxième social entre si l'amitié/la romance le justifie.
  if (ctx.others.length > 0) {
    const meilleur = [...ctx.others].sort((a, b) => b.amitie - a.amitie)[0]!;
    add(candidat('social:discuter', ctx), 50 + Math.max(0, meilleur.amitie) / 2);
    if (meilleur.amitie >= 20) add(candidat('social:plaisanter', ctx), 48);
    if (meilleur.romance >= 30) add(candidat('social:caliner', ctx), 48);
  }
  //5. Filet : souhaits de besoin sous le seuil (jamais de liste vide).
  for (const key of NEED_KEYS) {
    if (sim.besoins[key] >= WISH_NEED_TARGET) continue;
    const w = BESOIN_WISH[key];
    add({ id: `need:${key}`, ...w, kind: 'need', target: key }, 30 + (100 - sim.besoins[key]) / 2);
  }

  // Variété déterministe : petit jitter horaire (créneaux de2 h) pour que
  // deux générations au même score ne rendent pas toujours la même liste.
  const grille = ctx.clock.day * 31 + Math.floor(ctx.clock.minuteOfDay / 120);
  for (const c of cands) c.score += (hash(c.id) + grille) % 7;

  cands.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const out: Wish[] = [];
  for (const c of cands) {
    if (out.length >= WISH_MAX) break;
    out.push({ id: c.id, label: c.label, icon: c.icon, kind: c.kind, target: c.target });
  }
  // Filet de sécurité : aucun contexte ne doit pouvoir vider la liste.
  if (out.length < WISH_MIN) {
    for (const key of NEED_KEYS) {
      if (out.length >= WISH_MIN) break;
      const w = BESOIN_WISH[key];
      const cand: Wish = { id: `need:${key}`, ...w, kind: 'need', target: key };
      if (!exclude.has(cand.id) && !out.some((o) => o.id === cand.id)) out.push(cand);
    }
  }
  return out;
}

/** Réalise le premier souhait correspondant à `pred` : retrait, points de
 *  satisfaction, puis replacement pour garder la liste pleine.
 *  Retourne les points gagnés (0 si aucun souhait ne correspond). */
export function grantWish(
  sim: SimState,
  pred: (w: Wish) => boolean,
  ctx: WishCtx,
): number {
  const i = sim.wishes.findIndex(pred);
  if (i < 0) return 0;
  const accorde = sim.wishes[i]!;
  sim.wishes.splice(i, 1);
  sim.satisfaction += WISH_POINTS;
  const manque = WISH_MAX - sim.wishes.length;
  if (manque > 0) {
    const excl = new Set(sim.wishes.map((w) => w.id));
    excl.add(accorde.id); // jamais se re-proposer aussitôt après réalisation
    sim.wishes.push(...generateWishes(sim, ctx, excl).slice(0, manque));
  }
  return WISH_POINTS;
}

function isWish(v: unknown): v is Wish {
  if (typeof v !== 'object' || v === null) return false;
  const w = v as Record<string, unknown>;
  return (
    typeof w.id === 'string' &&
    typeof w.label === 'string' &&
    typeof w.icon === 'string' &&
    (w.kind === 'action' || w.kind === 'need' || w.kind === 'social') &&
    typeof w.target === 'string'
  );
}

/** Migration R2 (sauvegarde sans souhaits) : la liste absente ou invalide est
 *  régénérée, une liste valide est bornée à WISH_MAX. Jamais de crash. */
export function normalizeWishes(
  brut: unknown,
  sim: Pick<SimState, 'besoins' | 'traits' | 'emotion'>,
  ctx: WishCtx,
): Wish[] {
  if (Array.isArray(brut)) {
    const ok = brut
      .filter(isWish)
      // Migration étape1 : un souhait de besoin qui vise une clé sortie du
      // cahier (confort/environnement) est retiré — la régénération le remplace.
      .filter((w) => w.kind !== 'need' || NEED_KEYS.includes(w.target as NeedKey))
      .slice(0, WISH_MAX);
    if (ok.length >= WISH_MIN) return ok;
    // Trop court (liste partielle) : on complete proprement.
    const excl = new Set(ok.map((w) => w.id));
    const suite = generateWishes(sim, ctx, excl).slice(0, WISH_MAX - ok.length);
    return [...ok, ...suite];
  }
  return generateWishes(sim, ctx);
}
