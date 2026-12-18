import { describe, expect, it } from 'vitest';
import { createInitialState, apply } from '../src/sim/state';
import { REWARDS, rewardOwned } from '../src/sim/rewards';
import { TRAITS, pickTraits } from '../src/sim/traits';
import { GLYPHS } from '../src/ui/glyphs';
import { serializeState, deserializeState } from '../src/sim/serialize';

describe('étape3 · catalogue', () => {
  it('entrées valides : ids uniques, coûts > 0, glyphes et cibles existants', () => {
    const ids = REWARDS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(REWARDS.filter((r) => r.kind === 'potion').length).toBeGreaterThanOrEqual(2);
    expect(REWARDS.filter((r) => r.kind === 'trait').length).toBeGreaterThanOrEqual(2);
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
        // potion : humeur FORCÉE (émotion valide, durée > 0) OU débarras
        expect(r.potion ? !r.purge : !!r.purge).toBe(true);
        if (r.potion) {
          expect(r.potion.intensity).toBeGreaterThan(0);
          expect(r.potion.minutes).toBeGreaterThan(0);
        }
      }
    }
  });

  it('prix alignés sur Sims 4 (cahier §2 étape3) :200/500 potions,2000/3000 traits', () => {
    const par = (id: string) => REWARDS.find((r) => r.id === id)?.cout;
    expect(par('pw-joie')).toBe(200);
    expect(par('pw-assurance')).toBe(200);
    expect(par('pw-elan')).toBe(200);
    expect(par('pw-inspiration')).toBe(200);
    expect(par('pw-debarras')).toBe(500);
    expect(par('rw-urgence')).toBe(2000);
    expect(par('rw-autonome')).toBe(2000);
    expect(par('rw-immacule')).toBe(3000);
  });

  it('traits récompense jamais tirés à la création', () => {
    for (let seed = 0; seed < 30; seed++) {
      const traits = pickTraits(seed);
      expect(traits).not.toContain('sansUrgence');
      expect(traits).not.toContain('autonome');
      expect(traits).not.toContain('immacule');
    }
    for (const sim of createInitialState(7, 'Alex', 2).sims) {
      expect(sim.traits).not.toContain('sansUrgence');
      expect(sim.traits).not.toContain('autonome');
      expect(sim.traits).not.toContain('immacule');
    }
  });

  it('les anciennes récompenses objets/traits ont bien disparu (cahier §2)', () => {
    expect(REWARDS.some((r) => r.id === 'rw-plante' || r.id === 'rw-zen')).toBe(false);
    expect(TRAITS.zen).toBeUndefined();
    expect(TRAITS.etoile).toBeUndefined();
  });
});

describe('étape3 · achat (couvre apply buyReward)', () => {
  const avecPoints = (pts: number) => {
    const state = createInitialState(43, 'Alex', 1);
    state.sims[0]!.satisfaction = pts;
    return state;
  };

  it('achat d’un trait : dépense + trait permanent, reprise no-op', () => {
    const state = avecPoints(2100);
    const sim = state.sims[0]!;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-urgence' });
    expect(sim.traits).toContain('sansUrgence');
    expect(sim.satisfaction).toBe(100);
    // Reprise : déjà possédé → rien ne bouge.
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-urgence' });
    expect(sim.satisfaction).toBe(100);
    expect(sim.traits.filter((t) => t === 'sansUrgence').length).toBe(1);
    expect(rewardOwned(REWARDS.find((r) => r.id === 'rw-urgence')!, sim.traits)).toBe(true);
  });

  it('achat d’une potion d’humeur : dépense + moodlet « très »3 h, effet visible', () => {
    const state = avecPoints(200);
    const sim = state.sims[0]!;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'pw-joie' });
    expect(sim.satisfaction).toBe(0);
    const m = sim.moodlets.find((x) => x.source === 'potion:pw-joie');
    expect(m).toBeTruthy();
    expect(m!.emotion).toBe('content');
    expect(m!.intensity).toBe(4);
    expect(m!.expiresAt).toBe(180); //3 heures
    expect(sim.emotion).toBe('content'); // humeur recalculée dans la foulée
    // Usage unique mais revendable : on rachète → remplace, jamais d’empilement.
    sim.satisfaction = 200;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'pw-joie' });
    expect(
      sim.moodlets.filter((x) => x.source === 'potion:pw-joie').length,
    ).toBe(1);
  });

  it('potion de débarras : retire tous les négatifs, garde les positifs', () => {
    const state = avecPoints(500);
    const sim = state.sims[0]!;
    apply(state, { type: 'passWish', simId: sim.id, wishId: 'inexistant' }); // no-op, pose le contexte
    // Pose des moodlets de test (négatif + positif + neutre « bien »).
    sim.moodlets.push(
      { emotion: 'triste', intensity: 3, source: 'test:triste' },
      { emotion: 'content', intensity: 2, source: 'test:content' },
      { emotion: 'bien', intensity: 2, source: 'trait:test' },
    );
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'pw-debarras' });
    expect(sim.satisfaction).toBe(0);
    expect(sim.moodlets.some((m) => m.emotion === 'triste')).toBe(false);
    expect(sim.moodlets.some((m) => m.emotion === 'content')).toBe(true);
    expect(sim.moodlets.some((m) => m.emotion === 'bien')).toBe(true);
  });

  it('points insuffisants : rien ne bouge', () => {
    const state = avecPoints(10);
    const sim = state.sims[0]!;
    const traits = [...sim.traits];
    const n = sim.moodlets.length;
    apply(state, { type: 'buyReward', simId: sim.id, rewardId: 'rw-urgence' });
    expect(sim.satisfaction).toBe(10);
    expect(sim.traits).toEqual(traits);
    expect(sim.moodlets.length).toBe(n);
  });

  it('roundtrip : trait acheté conservé au chargement', () => {
    const state = avecPoints(3500); // Immaculé coûte3000 (prix TS4)
    apply(state, { type: 'buyReward', simId: 'sim-1', rewardId: 'rw-immacule' });
    const loaded = deserializeState(serializeState(state));
    expect(loaded).not.toBeNull();
    expect(loaded!.sims[0]!.traits).toContain('immacule');
    expect(loaded!.sims[0]!.satisfaction).toBe(500);
  });
});
