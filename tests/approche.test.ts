import { describe, expect, it } from 'vitest';
import { apply, createInitialState, findSim, step } from '../src/sim/state';
import { getRelation } from '../src/sim/relations';

// Retour « il discute de loin ? » : à distance, on marche d'abord ; les
// effets (relation, moodlets, durée) ne sont joués qu'à l'arrivée ; une
// séparation > SOCIAL_BREAK_DISTANCE arrête la discussion des deux côtés.
describe('conversation à distance', () => {
  it('écart 6 : marche d’abord, aucun effet tant qu’on n’est pas à portée', () => {
    const state = createInitialState(11, 'Alex', 2);
    const a = findSim(state, 'sim-1')!;
    const b = findSim(state, 'sim-2')!;
    b.x = a.x + 6;
    b.z = a.z;
    const rel0 = getRelation(state.relationships, 'sim-1', 'sim-2');
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(a.social).toBeNull();
    expect(a.socialPending).toEqual({ actionId: 'discuter', targetId: 'sim-2' });
    expect(a.path.length).toBeGreaterThan(0);
    expect(b.social).toBeNull();
    expect(getRelation(state.relationships, 'sim-1', 'sim-2')).toEqual(rel0);
  });

  it('à l’arrivée : la conversation démarre avec ses effets, pending libéré', () => {
    const state = createInitialState(11, 'Alex', 2);
    const a = findSim(state, 'sim-1')!;
    const b = findSim(state, 'sim-2')!;
    b.x = a.x + 6;
    b.z = a.z;
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    for (let i = 0; i < 400 && !a.social; i++) step(state, 1);
    expect(a.social).not.toBeNull();
    expect(b.social).not.toBeNull();
    expect(a.socialPending ?? null).toBeNull();
    expect(a.moodlets.some((m) => m.source === 'social:discuter')).toBe(true);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThanOrEqual(1.8 + 1e-6);
  });

  it('spawn proche (1,6) : déclenchement instantané — non-régression', () => {
    const state = createInitialState(11, 'Alex', 2);
    const a = findSim(state, 'sim-1')!;
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(a.social).not.toBeNull();
    expect(a.socialPending ?? null).toBeNull();
    expect(a.path).toHaveLength(0);
  });

  it('séparation pendant la discussion : les deux conversations s’arrêtent', () => {
    const state = createInitialState(11, 'Alex', 2); // spawn = 1,6 → instantané
    const a = findSim(state, 'sim-1')!;
    const b = findSim(state, 'sim-2')!;
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(a.social).not.toBeNull();
    b.x += 10; // écart ≈ 11,6 ≫ 2,4
    step(state, 1);
    expect(a.social).toBeNull();
    expect(b.social).toBeNull();
  });

  it('annulation pendant l’approche efface l’intention', () => {
    const state = createInitialState(11, 'Alex', 2);
    const a = findSim(state, 'sim-1')!;
    const b = findSim(state, 'sim-2')!;
    b.x = a.x + 6;
    b.z = a.z;
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(a.socialPending).toBeTruthy();
    apply(state, { type: 'cancelCurrentAction', simId: 'sim-1' });
    expect(a.socialPending ?? null).toBeNull();
    expect(a.path).toHaveLength(0);
  });
});

describe('conversation à travers la maison', () => {
  it('dedans/dehors à1,2 m : approche par la porte, aucun effet', () => {
    const state = createInitialState(11, 'Alex', 2);
    const a = findSim(state, 'sim-1')!;
    const b = findSim(state, 'sim-2')!;
    a.x = -6; a.z = -1.8; // devant la porte (dehors)
    b.x = -6; b.z = -3.0; // dans la maison — écart1,2 <1,8
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(a.social).toBeNull();
    expect(a.socialPending).toEqual({ actionId: 'discuter', targetId: 'sim-2' });
    expect(a.path.length).toBeGreaterThan(0); // traverse par la porte
  });

  it('discussion en cours qui passe dedans/dehors (écart <2,4) : coupée', () => {
    const state = createInitialState(11, 'Alex', 2);
    const a = findSim(state, 'sim-1')!;
    const b = findSim(state, 'sim-2')!;
    a.x = -6; a.z = -1.0; // dehors, devant la porte
    b.x = -6; b.z = -1.8; // dehors aussi → discussion ok (écart0,8)
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(a.social).not.toBeNull();
    b.z = -3.0; // rentre chez lui (écart2,0 <2,4 mais mur entre)
    step(state, 1);
    expect(a.social).toBeNull();
    expect(b.social).toBeNull();
  });
});
