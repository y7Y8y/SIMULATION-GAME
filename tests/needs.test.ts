import { describe, expect, it } from 'vitest';
import {
  addNeed,
  clampNeed,
  coreNeedAverage,
  decayNeeds,
  initialNeeds,
  NEED_KEYS,
  needState,
  worstNeed,
} from '../src/sim/needs';

describe('besoins', () => {
  it('les 8 besoins sont présents et initialisés', () => {
    const n = initialNeeds();
    for (const k of NEED_KEYS) {
      expect(typeof n[k]).toBe('number');
      expect(n[k]).toBeGreaterThanOrEqual(0);
      expect(n[k]).toBeLessThanOrEqual(100);
    }
  });

  it('décroît proportionnellement au temps', () => {
    const n = initialNeeds();
    const faim0 = n.faim;
    decayNeeds(n, 60);
    expect(n.faim).toBeLessThan(faim0);
    // environnement ne décroît pas (contextuel)
    expect(n.environnement).toBe(initialNeeds().environnement);
  });

  it('reste borné dans [0, 100]', () => {
    const n = initialNeeds();
    decayNeeds(n, 100000);
    for (const k of NEED_KEYS) {
      expect(n[k]).toBeGreaterThanOrEqual(0);
      expect(n[k]).toBeLessThanOrEqual(100);
    }
  });

  it('un besoin vide ne devient pas négatif', () => {
    expect(clampNeed(-3)).toBe(0);
    expect(clampNeed(130)).toBe(100);
    expect(clampNeed(Number.NaN)).toBe(0);
  });

  it('ajoute un gain avec plafond', () => {
    const n = initialNeeds();
    addNeed(n, 'faim', 1000);
    expect(n.faim).toBe(100);
    addNeed(n, 'faim', -30);
    expect(n.faim).toBe(70);
  });

  it('seuils vert/jaune/rouge', () => {
    expect(needState(80)).toBe('vert');
    expect(needState(50)).toBe('vert');
    expect(needState(30)).toBe('jaune');
    expect(needState(10)).toBe('rouge');
  });

  it('repère le besoin le plus critique', () => {
    const n = initialNeeds();
    n.vessie = 5;
    n.faim = 40;
    expect(worstNeed(n).key).toBe('vessie');
  });

  it("moyenne des besoins principaux exclut confort/environnement", () => {
    const n = initialNeeds();
    n.confort = 0;
    n.environnement = 0;
    const avg = coreNeedAverage(n);
    expect(avg).toBeGreaterThan(50);
  });
});
