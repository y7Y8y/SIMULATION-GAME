import { describe, expect, it } from 'vitest';
import {
  addNeed,
  barState,
  clampNeed,
  coreNeedAverage,
  decayNeeds,
  initialNeeds,
  NEED_KEYS,
  needState,
  worstNeed,
} from '../src/sim/needs';

describe('besoins', () => {
  it('les 6 besoins du cahier sont présents et initialisés', () => {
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
    // Étape1 : les6 clés décroissent toutes (confort/environnement sortis).
    expect(NEED_KEYS).toHaveLength(6);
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

  it('seuils vert/jaune/rouge (indice replié)', () => {
    expect(needState(80)).toBe('vert');
    expect(needState(50)).toBe('vert');
    expect(needState(30)).toBe('jaune');
    expect(needState(10)).toBe('rouge');
  });

  it('bandes de barre vert/jaune/orange/rouge (étape1 : 50/30/15)', () => {
    expect(barState(80)).toBe('vert');
    expect(barState(50)).toBe('vert');
    expect(barState(49)).toBe('jaune');
    expect(barState(30)).toBe('jaune');
    expect(barState(29)).toBe('orange');
    expect(barState(15)).toBe('orange');
    expect(barState(14)).toBe('rouge');
    expect(barState(0)).toBe('rouge');
  });

  it('repère le besoin le plus critique', () => {
    const n = initialNeeds();
    n.vessie = 5;
    n.faim = 40;
    expect(worstNeed(n).key).toBe('vessie');
  });

  it('moyenne des besoins = les 6 clés du cahier', () => {
    const n = initialNeeds();
    for (const k of NEED_KEYS) n[k] = 60;
    expect(coreNeedAverage(n)).toBe(60);
    n.social = 0;
    expect(coreNeedAverage(n)).toBeCloseTo(50);
  });
});
