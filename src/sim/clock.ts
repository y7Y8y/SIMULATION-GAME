/** Horloge de jeu — pas fixe, vitesses, formatage.
 *  Règle :1 unité de temps réelle (seconde) = 1 minute de jeu à vitesse 1×. */

export const MINUTES_PER_DAY = 1440;

/** Vitesses : pause, 1×, 3×, 8× (surcharge rapide). */
export const SPEED_MULTIPLIERS = [0, 1, 3, 8] as const;
export type Speed = 0 | 1 | 2 | 3;

export interface ClockState {
  /** Jour de jeu (1 = premier jour). */
  day: number;
  /** Minute du jour, 0 (minuit) … 1439 (23h59). */
  minuteOfDay: number;
}

export function initialClock(): ClockState {
  return { day: 1, minuteOfDay: 8 * 60 }; // début de partie : 8h00
}

/** Avance l'horloge de `minutes` (positif), gère le passage à minuit. */
export function advanceClock(clock: ClockState, minutes: number): ClockState {
  if (!Number.isFinite(minutes) || minutes <= 0) return clock;
  let { day, minuteOfDay } = clock;
  minuteOfDay += Math.floor(minutes);
  while (minuteOfDay >= MINUTES_PER_DAY) {
    minuteOfDay -= MINUTES_PER_DAY;
    day += 1;
  }
  return { day, minuteOfDay };
}

/** Heure formatée « 08:30 ». */
export function formatTime(minuteOfDay: number): string {
  const m = ((Math.floor(minuteOfDay) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Convertit un delta de temps réel en minutes de jeu entières selon la vitesse.
 *  Garde-fou : au plus `maxMinutes` minutes de jeu par appel (anti « catch-up »
 *  après mise en veille — cf. docs/02 §5). */
export function realMsToSimMinutes(
  realDeltaMs: number,
  speed: Speed,
  maxMinutes = 30,
): number {
  const multiplier = SPEED_MULTIPLIERS[speed];
  if (multiplier <= 0 || realDeltaMs <= 0) return 0;
  const minutes = Math.floor((realDeltaMs / 1000) * multiplier);
  return Math.min(minutes, maxMinutes);
}

/** Accumulateur à pas fixe :1 tick = 1 minute de jeu. */
export class ClockAccumulator {
  private accMs = 0;
  private readonly stepMs = 1000; // 1000 ms réels = 1 minute de jeu à 1×

  /** Retourne le nombre de minutes de jeu à appliquer pour ce frame. */
  tick(realDeltaMs: number, speed: Speed): number {
    const multiplier = SPEED_MULTIPLIERS[speed];
    if (multiplier <= 0 || realDeltaMs <= 0) return 0;
    this.accMs += realDeltaMs * multiplier; // lastTs réinitialisé au resume → pas de catch-up
    let simMinutes = 0;
    while (this.accMs >= this.stepMs) {
      this.accMs -= this.stepMs;
      simMinutes += 1;
      if (simMinutes >= 60) {
        this.accMs = 0; // au plus 60 min de jeu par frame (vitesse 8×)
        break;
      }
    }
    return simMinutes;
  }

  reset(): void {
    this.accMs = 0;
  }
}
