/** IA utilitaire (M2, docs/04 §M2) : parmi les besoins sous leur seuil,
 *  le plus bas l'emporte ; pour CE besoin, le meilleur objet est choisi
 *  par score (gain, préférence de trait, variété récente, distance).
 *  Les seuils sont modulés par les traits et repoussés par la satiété
 *  (une action récente qui comble le besoin). */

import type { NeedKey, Needs } from './needs';
import { findObjectType, OBJECT_TYPES, type PlacedObject } from './objects';
import { TRAITS } from './traits';
import type { Emotion } from './mood';

/** Niveaux d'autonomie du joueur (type Sims 4 : off/basse/moyenne/haute). */
export const AUTONOMY_LABELS = ['Basse', 'Moyenne', 'Haute'] as const;

/** Une émotion oriente les choix : on fait plus volontiers ce qui va avec. */
const EMOTION_BIAS: Partial<Record<Emotion, Partial<Record<NeedKey, number>>>> = {
  tendu: { confort: 1.6 },
  triste: { divertissement: 1.4 },
  joueux: { divertissement: 1.35 },
  ennuyeux: { divertissement: 1.5 },
  dynamique: { confort: 0.75 },
};

export interface AutoRule {
  need: NeedKey;
  /** En dessous de cette valeur, le besoin devient candidat. */
  threshold: number;
  typeId: string;
  actionId: string;
}

/** Seuils de base (M1.5) — documentent aussi l'objet/action de référence. */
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

/** Contexte Sim pour l'IA (optionnel : sans lui, comportement base). */
export interface AutoSimCtx {
  traits: readonly string[];
  recentActions?: readonly string[];
  x?: number;
  z?: number;
  /** Émotion dominante : oriente le score (EMOTION_BIAS). */
  emotion?: Emotion;
  /** Niveau du joueur :0 basse (critique),1 moyenne,2 haute (+ ennui). */
  niveau?: 0 | 1 | 2;
  /** Objets OCCUPÉS par un autre Sim — jamais proposés à celui-ci. */
  busy?: ReadonlySet<string>;
}

/** Effets d'une action (cache : actionId → besoins relevés). */
let effectsCache: Map<string, Partial<Record<NeedKey, number>>> | null = null;
function actionEffects(actionId: string): Partial<Record<NeedKey, number>> | null {
  if (!effectsCache) {
    effectsCache = new Map();
    for (const type of Object.values(OBJECT_TYPES)) {
      for (const a of type.actions) {
        if (!effectsCache.has(a.id)) effectsCache.set(a.id, a.effects);
      }
    }
  }
  return effectsCache.get(actionId) ?? null;
}

/** Satiété : combien de fois ce besoin a été comblé dans les 5 dernières
 *  actions (max 3) — chaque occurrence repousse le seuil de 15 points. */
function satiete(recent: readonly string[], need: NeedKey): number {
  let n = 0;
  for (const id of recent) {
    const fx = actionEffects(id);
    if (fx && (fx[need] ?? 0) > 0) n += 1;
  }
  return Math.min(n, 3);
}

/** Action à enclencher pour un Sim inactif, ou null (rien d'urgent). */
export function chooseAutoAction(
  needs: Needs,
  objects: readonly PlacedObject[],
  sim?: AutoSimCtx,
): AutoChoice | null {
  const traits = sim?.traits ?? [];
  const recent = sim?.recentActions ?? [];
  const niveau = sim?.niveau ?? 1;
  const emotion = sim?.emotion;
  const libres = sim?.busy?.size ? objects.filter((o) => !sim.busy!.has(o.id)) : objects;

  // 1) Candidats : besoin sous son seuil effectif (base + trait − satiété),
  //    du plus bas au plus haut (l'urgence reste reine). Le niveau du
  //    joueur resserre (basse) ou élargit (haute) ces seuils.
  // L'émotion pèse sur la sélection : Tendu veut se détendre AVANT les
  // autres besoins, Dynamique s'assoit moins volontiers, etc.
  const candidats: { need: NeedKey; poids: number }[] = [];
  const biaisDe = (need: NeedKey): number =>
    emotion ? (EMOTION_BIAS[emotion]?.[need] ?? 1) : 1;
  for (const rule of AUTO_RULES) {
    let seuil = rule.threshold;
    for (const t of traits) {
      const s = TRAITS[t]?.seuil?.[rule.need];
      if (s !== undefined && s > seuil) seuil = s;
    }
    if (niveau === 0) seuil = Math.round(seuil * 0.5);
    else if (niveau === 2) seuil = Math.min(95, seuil + 15);
    seuil -= 15 * satiete(recent, rule.need);
    const v = needs[rule.need];
    if (v < seuil) candidats.push({ need: rule.need, poids: v / biaisDe(rule.need) });
  }
  // Ennui (haute autonomie) : tout va bien → il va se divertir tout seul.
  if (niveau === 2 && AUTO_RULES.every((r) => needs[r.need] >= 55)) {
    const ennuiSeuil = 75 - 15 * satiete(recent, 'divertissement');
    if (needs.divertissement < ennuiSeuil) {
      candidats.push({
        need: 'divertissement',
        poids: needs.divertissement / biaisDe('divertissement'),
      });
    }
  }
  candidats.sort((a, b) => a.poids - b.poids);

  // 2) Pour chaque besoin candidat, le meilleur objet (score) ; si aucun
  //    objet n'élève ce besoin, on passe au besoin suivant.
  for (const { need } of candidats) {
    const best = bestActionFor(need, libres, sim, recent, traits);
    if (best) return best;
  }
  return null;
}

/** Meilleur (objet, action) pour élever `need` — gain d'abord, puis
 *  préférence de trait, variété (ne pas répéter) et proximité. */
function bestActionFor(
  need: NeedKey,
  objects: readonly PlacedObject[],
  sim: AutoSimCtx | undefined,
  recent: readonly string[],
  traits: readonly string[],
): AutoChoice | null {
  let best: AutoChoice | null = null;
  let bestScore = -Infinity;
  for (const placed of objects) {
    const type = findObjectType(placed.typeId);
    for (const action of type.actions) {
      const gain = action.effects[need] ?? 0;
      if (gain <= 0) continue;
      let score = gain;
      for (const t of traits) score *= TRAITS[t]?.biais?.[action.id] ?? 1;
      let repeats = 0;
      for (const id of recent) if (id === action.id) repeats += 1;
      score /= 1 + repeats; // variété : alterne manger/encas, télé/…
      if (sim?.x !== undefined && sim?.z !== undefined) {
        const d = Math.hypot(placed.use.x - sim.x, placed.use.z - sim.z);
        score /= 1 + d / 12;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { objectId: placed.id, actionId: action.id };
      }
    }
  }
  return best;
}
