import { describe, expect, it } from 'vitest';
import { createInitialState, apply } from '../src/sim/state';
import { REWARDS, emplacementLibre, rewardOwned } from '../src/sim/rewards';
import { OBJECT_TYPES } from '../src/sim/objects';
import { TRAITS, pickTraits } from '../src/sim/traits';
import { GLYPHS } from '../src/ui/glyphs';
import { serializeState, deserializeState } from '../src/sim/serialize';

describe('R2-2 · catalogue', () => {
  it('entrées valides : ids uniques, coûts > 0, glyphes et cibles existants', () => {
    const ids = REWARDS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of REWARDS) {
      expect(r.cout).toBeGreaterThan(0);
      expect(GLYPHS[r.icon]).toBeTruthy();
      expect(r.label.length).toBeGreaterThan(0);
      expect(r.desc.length).toBeGreaterThan(0);
      if (r.kind === 'trait') {
        expect(r.traitId).toBeTruthy();
        expect(TRAITS[r.traitId!]).toBeTruthy();
        expect(TRAITS[r.traitId!]?.reward).toBe(true);
      } else {
        expect(r.typeId).toBeTruthy();
        expect(OBJECT_TYPES[r.typeId!]).toBeTruthy();
        expect(r.place).toBeTruthy();
      }
    }
  });

  it('emplacements des objets : marchables et hors de toute empreinte', () => {
    const state = createInitialState(41, 'Alex', 1);
    for (const r of REWARDS.filter((x) => x.kind === 'objet')) {
      expect(state.nav.isWalkable(r.place!.x, r.place!.z)).toBe(true);
      expect(state.nav.isWalkable(r.place!.useX, r.place!.useZ)).toBe(true);
      expect(emplacementLibre(state.objects, r)).toBe(true);
    }
  });

  it('traits récompense jamais tirés à la création', () => {
    for (let seed = 0; seed < 30; seed++) {
      const traits = pickTraits(seed);
      expect(traits).not.toContain('zen');
      expect(traits).not.toContain('etoile');
    }
    for (const sim of createInitialState(7, 'Alex', 2).sims) {
      expect(sim.traits).not.toContain('zen');
      expect(sim.traits).not.toContain('etoile');
    }
  });
});

describe('R2-2 · achat (couvre apply buyReward)', () => {
  const avecPoints = (pts: number) => {
    const state = createInitialState(43, 'Alex', 1);
    state.sims[0]!.satisfaction = pts;
    return state;
  };

  it('achat d’un trait : dépense, trait + moodlet permanent, reprise no-op', () => {
    const state = avecPoints(100);
    const sim = state.sims[0]!;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-zen' });
    expect(sim.traits).toContain('zen');
    expect(sim.satisfaction).toBe(25);
    expect(
      sim.moodlets.some((m) => m.source === 'trait:zen' && m.expiresAt === undefined),
    ).toBe(true);
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-zen' });
    expect(sim.satisfaction).toBe(25);
    expect(sim.traits.filter((t) => t === 'zen').length).toBe(1);
  });

  it('achat d’un objet : dépense, objet posé, nav reconstruite, reprise no-op', () => {
    const state = avecPoints(50);
    const sim = state.sims[0]!;
    const r = REWARDS.find((x) => x.id === 'rw-plante')!;
    const n = state.objects.length;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-plante' });
    expect(state.objects.length).toBe(n + 1);
    expect(sim.satisfaction).toBe(25);
    expect(rewardOwned(r, sim.traits, state.objects)).toBe(true);
    // L’empreinte du nouvel objet est maintenant bloquée dans la grille.
    expect(state.nav.isWalkable(r.place!.x, r.place!.z)).toBe(false);
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-plante' });
    expect(state.objects.length).toBe(n + 1);
  });

  it('points insuffisants : rien ne bouge', () => {
    const state = avecPoints(10);
    const sim = state.sims[0]!;
    const traits = [...sim.traits];
    const n = state.objects.length;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-plante' });
    expect(sim.satisfaction).toBe(10);
    expect(sim.traits).toEqual(traits);
    expect(state.objects.length).toBe(n);
  });

  it('roundtrip : récompenses achetées conservées, nav rebâtie au chargement', () => {
    const state = avecPoints(200); // banc40 + étoile75
    apply(state, { type: 'buyReward', simId: 'sim-1', rewardId: 'rw-banc' });
    apply(state, { type: 'buyReward', simId: 'sim-1', rewardId: 'rw-etoile' });
    const loaded = deserializeState(serializeState(state));
    expect(loaded).not.toBeNull();
    expect(loaded!.sims[0]!.traits).toContain('etoile');
    const banc = REWARDS.find((x) => x.id === 'rw-banc')!;
    expect(rewardOwned(banc, loaded!.sims[0]!.traits, loaded!.objects)).toBe(true);
    expect(loaded!.nav.isWalkable(banc.place!.x, banc.place!.z)).toBe(false);
  });
});
