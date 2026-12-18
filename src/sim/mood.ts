/** Émotions & moodlets (docs/01 §2.2).
 *  Une humeur = somme des points d'émotion des moodlets actifs ; sinon « bien ». */

import { PHYSICAL_KEYS, coreNeedAverage, type NeedKey, type Needs } from './needs';

export type Emotion =
  | 'bien'
  | 'content'
  | 'confiant'
  | 'concentre'
  | 'dynamique'
  | 'inspire'
  | 'joueux'
  | 'seducteur'
  | 'colere'
  | 'triste'
  | 'gene'
  | 'tendu'
  | 'malaise'
  | 'ennuyeux';

/** Emotions positives (priorité à l'égalité de points). */
const POSITIVE: ReadonlySet<Emotion> = new Set([
  'content',
  'confiant',
  'concentre',
  'dynamique',
  'inspire',
  'joueux',
  'seducteur',
]);

export interface Moodlet {
  emotion: Emotion;
  /** Points d'émotion (1 faible … 5 fort). */
  intensity: number;
  /** Minute absolue d'expiration (state.timeMinutes) ; undefined = permanent. */
  expiresAt?: number;
  /** Identité de la source pour remplacer un moodlet équivalent. */
  source: string;
}

export function addMoodlet(list: Moodlet[], moodlet: Moodlet, now: number): void {
  // Remplace le moodlet de même source (pas d'empilement infini).
  const idx = list.findIndex((m) => m.source === moodlet.source);
  if (idx >= 0) list.splice(idx, 1);
  if (moodlet.expiresAt !== undefined && moodlet.expiresAt <= now) return;
  list.push(moodlet);
}

/** Retire les moodlets expirés. */
export function expireMoodlets(list: Moodlet[], now: number): Moodlet[] {
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    if (m.expiresAt !== undefined && m.expiresAt <= now) list.splice(i, 1);
  }
  return list;
}

/** Émotion dominante : plus grande somme d'intensités ; égalité → positive. */
export function dominantEmotion(moodlets: readonly Moodlet[]): Emotion {
  const totals = new Map<Emotion, number>();
  for (const m of moodlets) {
    totals.set(m.emotion, (totals.get(m.emotion) ?? 0) + m.intensity);
  }
  let best: Emotion = 'bien';
  let bestScore = 0;
  for (const [emo, score] of totals) {
    if (score > bestScore) {
      best = emo;
      bestScore = score;
    } else if (score === bestScore && POSITIVE.has(emo) && !POSITIVE.has(best)) {
      best = emo;
    }
  }
  return best;
}

/** Moodlets dérivés des besoins : malaise si un besoin PHYSIQUE est bas
 *  (étape1, TS4 : Uncomfortable = faim/vessie/hygiène/énergie — « drop to
 *  red », la barre jaune sert à prévenir). Seuil = rouge du cahier §2
 *  (<15, le même « urgent » que l'indice replié) ; intensité qui monte dans
 *  le rouge (<10 →4, sinon3) ; le moodlet disparaît dès que le besoin sort
 *  du rouge. Social/divertissement bas ne donnent pas de malaise (leur
 *  humeur viendra avec l'étape émotions, cahier §3). */
export function needsMoodlet(needs: Needs, now: number): Moodlet | undefined {
  let key: NeedKey = 'faim';
  let value = Infinity;
  for (const k of PHYSICAL_KEYS) {
    if (needs[k] < value) {
      value = needs[k];
      key = k;
    }
  }
  if (value < 15) {
    const severity = value < 10 ? 4 : 3;
    return { emotion: 'malaise', intensity: severity, source: `needs:${key}` };
  }
  if (coreNeedAverage(needs) >= 80) {
    return { emotion: 'content', intensity: 2, expiresAt: now + 60, source: 'needs:global' };
  }
  return undefined;
}

/** Environnement (positionnel) : un décor riche inspire, un coin morne
 *  ou la poubelle à côté ennuie (M2b). Reçoit le score de décor calculé
 *  par le step (l'environnement n'est plus un besoin, étape1). */
export function decorMoodlet(decor: number): Moodlet | undefined {
  if (decor >= 80) return { emotion: 'inspire', intensity: 2, source: 'needs:decor' };
  if (decor <= 25) return { emotion: 'ennuyeux', intensity: 2, source: 'needs:decor' };
  return undefined;
}

/** Recalcule les moodlets dépendants des besoins puis l'émotion dominante.
 *  `decor` = score de décor de la pièce (dérivé, jamais un besoin). */
export function refreshMood(needs: Needs, moodlets: Moodlet[], now: number, decor: number): Emotion {
  // Supprime l'ancien moodlet besoin, ré-applique le nouveau.
  for (let i = moodlets.length - 1; i >= 0; i--) {
    if (moodlets[i]!.source.startsWith('needs:')) moodlets.splice(i, 1);
  }
  const derived = needsMoodlet(needs, now);
  if (derived) moodlets.push(derived);
  const environnement = decorMoodlet(decor);
  if (environnement) moodlets.push(environnement);
  // Un besoin rouge écrase les petites joies : le malaise passe devant
  // (un Sim à bout de social n'est pas « Inspiré » parce que sa pièce est jolie).
  const rouge = moodlets.find((m) => m.source.startsWith('needs:') && !POSITIVE.has(m.emotion));
  if (rouge) {
    for (let i = moodlets.length - 1; i >= 0; i--) {
      const m = moodlets[i]!;
      if (m !== rouge && POSITIVE.has(m.emotion)) moodlets.splice(i, 1);
    }
  }
  expireMoodlets(moodlets, now);
  return dominantEmotion(moodlets);
}

/** Potion de débarras (étape3, type TS4 « Moodlet Solver ») : retire TOUS
 *  les moodlets négatifs ; garde les positifs et les neutres (« bien » des
 *  traits). Retourne le nombre retirés. */
export function purgeNegativeMoodlets(list: Moodlet[]): number {
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    if (m.emotion !== 'bien' && !POSITIVE.has(m.emotion)) {
      list.splice(i, 1);
      n++;
    }
  }
  return n;
}

/** Humeurs laissées par les actions terminées (M2) — source `act:<id>`. */
export const ACTION_MOODLETS: Record<
  string,
  { emotion: Emotion; intensity: number; minutes: number }
> = {
  manger: { emotion: 'content', intensity: 1, minutes: 90 },
  encas: { emotion: 'content', intensity: 1, minutes: 60 },
  dormir: { emotion: 'content', intensity: 2, minutes: 120 },
  sieste: { emotion: 'content', intensity: 1, minutes: 60 },
  seDoucher: { emotion: 'content', intensity: 2, minutes: 180 },
  toilettes: { emotion: 'content', intensity: 1, minutes: 60 },
  tv: { emotion: 'joueux', intensity: 2, minutes: 120 },
  asseoir: { emotion: 'content', intensity: 1, minutes: 45 },
};
