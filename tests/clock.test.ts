import { describe, expect, it } from 'vitest';
import {
  advanceClock,
  ClockAccumulator,
  formatTime,
  initialClock,
  MINUTES_PER_DAY,
  realMsToSimMinutes,
} from '../src/sim/clock';

describe('horloge', () => {
  it('commence à 8h00 jour 1', () => {
    const c = initialClock();
    expect(c).toEqual({ day: 1, minuteOfDay: 8 * 60 });
  });

  it('passe à minuit et incrémente le jour', () => {
    let c = initialClock();
    c = advanceClock(c, MINUTES_PER_DAY - 8 * 60); // jusqu'à 23:59→00:00? 8h→24h
    expect(c.minuteOfDay).toBe(0);
    expect(c.day).toBe(2);
    c = advanceClock(c, 90);
    expect(c.minuteOfDay).toBe(90);
    expect(c.day).toBe(2);
  });

  it('ignore les avances nulles ou négatives', () => {
    const c = initialClock();
    expect(advanceClock(c, 0)).toBe(c);
    expect(advanceClock(c, -5)).toBe(c);
  });

  it("gère plusieurs jours en une avance", () => {
    const c = advanceClock(initialClock(), MINUTES_PER_DAY * 3 + 60);
    expect(c.day).toBe(4);
    expect(c.minuteOfDay).toBe(8 * 60 + 60);
  });

  it("formate l'heure", () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(8 * 60 + 5)).toBe('08:05');
    expect(formatTime(1439)).toBe('23:59');
  });
});

describe('conversion temps réel → jeu', () => {
  it('0 en pause', () => {
    expect(realMsToSimMinutes(1000, 0)).toBe(0);
  });
  it('1× = 1 minute par seconde', () => {
    expect(realMsToSimMinutes(1000, 1)).toBe(1);
    expect(realMsToSimMinutes(4999, 1)).toBe(4);
  });
  it('8× = 8 minutes par seconde', () => {
    expect(realMsToSimMinutes(1000, 3)).toBe(8);
  });
  it('borne le catch-up après veille', () => {
    expect(realMsToSimMinutes(60 * 60 * 1000, 1)).toBe(30);
  });
});

describe('ClockAccumulator (pas fixe)', () => {
  it('distribue des minutes entières', () => {
    const acc = new ClockAccumulator();
    expect(acc.tick(400, 1)).toBe(0);
    expect(acc.tick(700, 1)).toBe(1);
    expect(acc.tick(2000, 1)).toBe(2);
  });
  it('produit rien en pause', () => {
    const acc = new ClockAccumulator();
    expect(acc.tick(5000, 0)).toBe(0);
  });
  it('reste déterministe (mêmes entrées → mêmes sorties)', () => {
    const a = new ClockAccumulator();
    const b = new ClockAccumulator();
    const frames = [33, 16, 500, 100, 16];
    const ra = frames.map((f) => a.tick(f, 2));
    const rb = frames.map((f) => b.tick(f, 2));
    expect(ra).toEqual(rb);
  });
});
