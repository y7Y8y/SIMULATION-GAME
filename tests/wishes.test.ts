import { describe, expect, it } from 'vitest';
import { createInitialState, apply, step } from '../src/sim/state';
import {
  generateWishes,
  grantWish,
  WISH_MAX,
  WISH_MIN,
  WISH_POINTS,
  type Wish,
  type WishCtx,
} from '../src/sim/wishes';
import { serializeState, deserializeState } from '../src/sim/serialize';
import { DEFAULT_OBJECTS } from '../src/sim/objects';
import { GLYPHS } from '../src/ui/glyphs';

const ctx = (over: Partial<WishCtx> = {}): WishCtx => ({
  objects: DEFAULT_OBJECTS,
  others: [{ id: 'sim-2', nom: 'Léa', amitie: 10, romance: 0 }],
  clock: { day: 1, minuteOfDay: 480 },
  ...over,
});

const wish = (over: Partial<Wish> & Pick<Wish, 'id' | 'kind' | 'target'>): Wish => ({
  label: 'Test',
  icon: 'etoile',
  ...over,
});

describe('R2 · souhaits — génération', () => {
  it('création :3 à4 souhaits valides par Sim, sans doublon', () => {
    const state = createInitialState(3, 'Alex', 2);
    for (const sim of state.sims) {
      expect(sim.wishes.length).toBeGreaterThanOrEqual(WISH_MIN);
      expect(sim.wishes.length).toBeLessThanOrEqual(WISH_MAX);
      const ids = sim.wishes.map((w) => w.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const w of sim.wishes) {
        expect(w.label.length).toBeGreaterThan(0);
        expect(GLYPHS[w.icon]).toBeTruthy();
        expect(['action', 'need', 'social']).toContain(w.kind);
      }
      expect(sim.satisfaction).toBe(0);
    }
  });

  it('objets absents : aucun souhait d’action (filet = besoins)', () => {
    const sim = createInitialState(5).sims[0]!;
    const liste = generateWishes(sim, ctx({ objects: [] }));
    expect(liste.length).toBeGreaterThanOrEqual(WISH_MIN);
    expect(liste.some((w) => w.kind === 'action')).toBe(false);
  });

  it('déterministe : même contexte → même liste', () => {
    const sim = createInitialState(9, 'Alex', 2).sims[0]!;
    const c = ctx();
    expect(generateWishes(sim, c)).toEqual(generateWishes(sim, c));
  });
});

describe('R2 · souhaits — réalisation (couvre step/apply)', () => {
  it('action terminée via step() : +points, souhait remplacé', () => {
    const state = createInitialState(11, 'Alex', 2);
    const sim = state.sims[0]!;
    sim.wishes = [wish({ id: 'action:dormir', kind: 'action', target: 'dormir' })];
    apply(state, { type: 'enqueueAction', simId: sim.id, objectId: 'o-lit', actionId: 'dormir' });
    step(state, 430); // dormir =420 min : l'action se termine dans ce pas
    expect(sim.satisfaction).toBeGreaterThanOrEqual(WISH_POINTS);
    expect(sim.wishes.some((w) => w.id === 'action:dormir')).toBe(false);
    expect(sim.wishes.length).toBeLessThanOrEqual(WISH_MAX);
  });

  it('seuil de besoin via step() : +points quand le besoin passe85 %', () => {
    const state = createInitialState(13, 'Alex', 2);
    const sim = state.sims[0]!;
    sim.wishes = [wish({ id: 'need:divertissement', kind: 'need', target: 'divertissement' })];
    sim.besoins.divertissement = 40;
    apply(state, { type: 'enqueueAction', simId: sim.id, objectId: 'o-tv', actionId: 'tv' });
    step(state, 100); // tv =90 min → +65 de divertissement →105 (borné100)
    expect(sim.satisfaction).toBeGreaterThanOrEqual(WISH_POINTS);
    expect(sim.wishes.some((w) => w.id === 'need:divertissement')).toBe(false);
  });

  it('interaction sociale via apply() : souhait social réalisé', () => {
    const state = createInitialState(17, 'Alex', 2);
    const sim = state.sims[0]!;
    sim.wishes = [
      wish({ id: 'social:discuter', kind: 'social', target: 'discuter', label: 'Discuter avec Léa' }),
    ];
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(sim.satisfaction).toBe(WISH_POINTS);
    expect(sim.wishes.some((w) => w.id === 'social:discuter')).toBe(false);
  });

  it('plafond : enchaîner les réalisations garde la liste entre3 et4', () => {
    const sim = createInitialState(19, 'Alex', 2).sims[0]!;
    for (let i = 0; i < 8; i++) {
      expect(grantWish(sim, () => true, ctx())).toBe(WISH_POINTS);
      expect(sim.wishes.length).toBeGreaterThanOrEqual(WISH_MIN);
      expect(sim.wishes.length).toBeLessThanOrEqual(WISH_MAX);
    }
    expect(sim.satisfaction).toBe(8 * WISH_POINTS);
  });

  it('aucun souhait correspondant :0 point, liste intacte', () => {
    const sim = createInitialState(31, 'Alex', 2).sims[0]!;
    const avant = [...sim.wishes];
    expect(grantWish(sim, () => false, ctx())).toBe(0);
    expect(sim.satisfaction).toBe(0);
    expect(sim.wishes).toEqual(avant);
  });
});

describe('R2 · souhaits — sauvegarde et migration', () => {
  it('migration : sauvegarde sans souhaits → régénérée, satisfaction0', () => {
    const state = createInitialState(23, 'Alex', 2);
    state.sims[0]!.satisfaction = 75;
    const brut = JSON.parse(serializeState(state)) as {
      sims: { wishes?: unknown; satisfaction?: unknown }[];
    };
    for (const s of brut.sims) {
      delete s.wishes;
      delete s.satisfaction;
    }
    const loaded = deserializeState(JSON.stringify(brut));
    expect(loaded).not.toBeNull();
    for (const sim of loaded!.sims) {
      expect(sim.wishes.length).toBeGreaterThanOrEqual(WISH_MIN);
      expect(sim.wishes.length).toBeLessThanOrEqual(WISH_MAX);
      expect(sim.satisfaction).toBe(0);
    }
  });

  it('roundtrip : souhaits et points conservés à l’identique', () => {
    const state = createInitialState(29, 'Alex', 2);
    state.sims[0]!.satisfaction = 100;
    const w0 = state.sims[0]!.wishes;
    const loaded = deserializeState(serializeState(state));
    expect(loaded).not.toBeNull();
    expect(loaded!.sims[0]!.satisfaction).toBe(100);
    expect(loaded!.sims[0]!.wishes).toEqual(w0);
  });
});
