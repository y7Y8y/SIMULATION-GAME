import { describe, expect, it } from 'vitest';
import { chooseAutoAction } from '../src/sim/autonomy';
import { decayNeeds, initialNeeds } from '../src/sim/needs';
import { apply, createInitialState, findSim, step } from '../src/sim/state';
import { pickTraits, TRAITS, TRAIT_IDS } from '../src/sim/traits';

describe('traits (étape4 · catégories Simology)', () => {
  it('chaque trait porte une catégorie valide (émotionnel/loisir/mode de vie/social)', () => {
    const valid = new Set(['emotionnel', 'loisir', 'modeDeVie', 'social']);
    const ids = Object.keys(TRAITS);
    expect(ids.length).toBeGreaterThanOrEqual(8);
    for (const id of ids) {
      const t = TRAITS[id]!;
      expect(t.cat, id).toBeDefined();
      expect(valid.has(t.cat!), `${id} → ${t.cat}`).toBe(true);
    }
  });
});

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

  it('l’émotion oriente le choix (Ennuyeux → se divertir)', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();
    needs.faim = 8; // sous le seuil faim (25)
    needs.divertissement = 10; // sous le seuil divertissement (25)
    // Base : la faim est plus urgente (poids 8 < 10) → manger.
    expect(chooseAutoAction(needs, objects, { traits: [] })?.actionId).toBe('manger');
    // Ennuyeux : divertissement ×1,5 → 10/1.5 = 6,67 < 8 → la télé passe
    // devant (le biais Tendu→confort a disparu avec le besoin, étape1).
    expect(
      chooseAutoAction(needs, objects, { traits: [], emotion: 'ennuyeux' })?.actionId,
    ).toBe('tv');
  });

  it('le décor vit : dehors = pas d’humeur, près de la plante = inspiré', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    step(state, 1);
    // Le décor n'est plus un besoin (étape1) : seul le moodlet le traduit.
    expect(sim.besoins).not.toHaveProperty('environnement');
    expect(sim.moodlets.some((m) => m.source === 'needs:decor')).toBe(false);
    sim.x = -9;
    sim.z = -4.5;
    sim.moodlets = [];
    step(state, 1);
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
