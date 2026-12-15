import { describe, expect, it } from 'vitest';
import { chooseAutoAction } from '../src/sim/autonomy';
import { decayNeeds, initialNeeds } from '../src/sim/needs';
import { apply, createInitialState, findSim, step } from '../src/sim/state';
import { pickTraits, TRAIT_IDS } from '../src/sim/traits';

describe('traits (M2)', () => {
  it('trois traits distincts, déterministes par graine', () => {
    for (const seed of [1, 42, 7]) {
      const t = pickTraits(seed);
      expect(t).toHaveLength(3);
      expect(new Set(t).size).toBe(3);
      for (const id of t) expect(TRAIT_IDS).toContain(id);
    }
    expect(pickTraits(42)).toEqual(pickTraits(42));
  });

  it('les traits modulent la décroissance (Dormeur, Nerveux)', () => {
    const base = decayNeeds(initialNeeds(), 60);
    const dormeur = decayNeeds(initialNeeds(), 60, ['dormeur']);
    expect(dormeur.energie).toBeGreaterThan(base.energie);
    const nerveux = decayNeeds(initialNeeds(), 60, ['nerveux']);
    expect(nerveux.vessie).toBeLessThan(base.vessie);
  });

  it('seuil du trait : Propre douche plus tôt que le base', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();
    needs.hygiene = 60;
    expect(chooseAutoAction(needs, objects)).toBeNull(); // base : 25
    expect(chooseAutoAction(needs, objects, { traits: ['propre'] })?.actionId).toBe('seDoucher');
  });

  it('satiété : après un repas, pas de re-boucle tant que pas affamé', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();
    needs.faim = 20; // sous le seuil base 25
    expect(
      chooseAutoAction(needs, objects, { traits: [], recentActions: [] })?.actionId,
    ).toBe('manger');
    expect(
      chooseAutoAction(needs, objects, { traits: [], recentActions: ['manger'] }),
    ).toBeNull();
  });

  it('le Sim naît avec ses 3 traits et leurs moodlets de personnalité', () => {
    const sim = findSim(createInitialState(7), 'sim-1')!;
    expect(sim.traits).toHaveLength(3);
    const perso = sim.moodlets.filter((m) => m.source.startsWith('trait:'));
    expect(perso).toHaveLength(3);
  });

  it('niveau d’autonomie : basse = critique seul, haute = agit plus tôt', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();
    needs.faim = 20;
    expect(chooseAutoAction(needs, objects, { traits: [], niveau: 0 })).toBeNull();
    expect(chooseAutoAction(needs, objects, { traits: [], niveau: 1 })?.actionId).toBe('manger');
    expect(chooseAutoAction(needs, objects, { traits: [], niveau: 2 })?.actionId).toBe('manger');
  });

  it('haute autonomie : tout va bien → il va se divertir (ennui)', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();
    expect(chooseAutoAction(needs, objects, { traits: [], niveau: 1 })).toBeNull();
    expect(chooseAutoAction(needs, objects, { traits: [], niveau: 2 })?.actionId).toBe('tv');
  });

  it('l’émotion oriente le choix (Tendu → se détendre)', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();
    needs.confort = 10; // sous le seuil confort (15)
    needs.divertissement = 8; // sous le seuil divertissement (25), plus urgent de base
    expect(chooseAutoAction(needs, objects, { traits: [] })?.actionId).toBe('tv');
    // Tendu : se détendre passe devant (poids 10/1.6 = 6.25 < 8).
    expect(
      chooseAutoAction(needs, objects, { traits: [], emotion: 'tendu' })?.actionId,
    ).toBe('asseoir');
  });

  it('le décor vit : dehors = 30, près de la plante = inspiré', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    step(state, 1);
    expect(sim.besoins.environnement).toBe(30);
    sim.x = -9;
    sim.z = -4.5;
    sim.moodlets = [];
    step(state, 1);
    expect(sim.besoins.environnement).toBeGreaterThanOrEqual(80);
    expect(sim.moodlets.some((m) => m.source === 'needs:decor')).toBe(true);
    expect(sim.emotion).toBe('inspire');
  });

  it('un trait amplifie l’humeur de son action (Gourmand +1)', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.traits = ['gourmand'];
    sim.moodlets = [];
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    for (let i = 0; i < 400; i++) {
      const actif =
        sim.current !== null || sim.pending !== null || sim.path.length > 0 || sim.queue.length > 0;
      if (!actif) break;
      step(state, 1);
    }
    const m = sim.moodlets.find((x) => x.source === 'act:manger');
    expect(m?.intensity).toBe(2);
  });

  it('une action terminée laisse son moodlet d’activité', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-douche', actionId: 'seDoucher' });
    for (let i = 0; i < 400; i++) {
      const actif =
        sim.current !== null || sim.pending !== null || sim.path.length > 0 || sim.queue.length > 0;
      if (!actif) break;
      step(state, 1);
    }
    expect(sim.moodlets.some((m) => m.source === 'act:seDoucher')).toBe(true);
  });
});
