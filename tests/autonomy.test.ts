import { describe, expect, it } from 'vitest';
import {
  apply,
  AUTO_HOLD_MINUTES,
  createInitialState,
  findSim,
  step,
  type GameState,
} from '../src/sim/state';
import { chooseAutoAction, AUTO_RULES } from '../src/sim/autonomy';
import { initialNeeds } from '../src/sim/needs';

/** Joue jusqu'à ce que le Sim soit inactif (ou `max` minutes écoulées). */
function jouerJusquInactif(state: GameState, max: number): number {
  const sim = findSim(state, 'sim-1')!;
  let elapsed = 0;
  while (elapsed < max) {
    const actif =
      sim.current !== null || sim.pending !== null || sim.path.length > 0 || sim.queue.length > 0;
    if (!actif) break;
    step(state, 1);
    elapsed += 1;
  }
  return elapsed;
}

describe('autonomie fondation', () => {
  it('un Sim affamé va manger tout seul, puis ne répète pas', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.faim = 10;

    step(state, 1);
    expect(sim.current !== null || sim.pending !== null).toBe(true); // a décidé

    const elapsed = jouerJusquInactif(state, 600);
    expect(elapsed).toBeGreaterThan(0);
    // repas complet : +45 depuis ~10 (et au-dessus du seuil de25 → pas de re-boucle)
    expect(sim.besoins.faim).toBeGreaterThan(50);
    expect(sim.current).toBeNull();

    // Besoin rétabli : aucune nouvelle action automatique
    step(state, 10);
    expect(sim.queue).toHaveLength(0);
    expect(sim.pending).toBeNull();
  });

  it('besoins neufs : aucune action automatique', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    for (let i = 0; i < 180; i++) step(state, 1);
    expect(sim.current).toBeNull();
    expect(sim.pending).toBeNull();
    expect(sim.queue).toHaveLength(0);
    expect(sim.path).toHaveLength(0);
  });

  it('le besoin le plus bas sous son seuil l’emporte', () => {
    const objects = createInitialState(1).objects;
    const needs = initialNeeds();

    // Rien sous les seuils
    expect(chooseAutoAction(needs, objects)).toBeNull();

    // faim 10 < vessie 20 → faim gagne
    needs.faim = 10;
    needs.vessie = 20;
    expect(chooseAutoAction(needs, objects)?.actionId).toBe('manger');

    // vessie devient le plus bas → toilettes
    needs.vessie = 5;
    expect(chooseAutoAction(needs, objects)?.actionId).toBe('toilettes');

    // objet absent du lot → rien (pas de crash)
    expect(chooseAutoAction(needs, [])).toBeNull();
  });

  it('épuisé → il va dormir et récupère réellement', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.energie = 10;

    step(state, 1);
    expect(sim.current !== null || sim.pending !== null).toBe(true);

    jouerJusquInactif(state, 700); // trajet + 420 min de sommeil
    expect(sim.besoins.energie).toBeGreaterThan(80);
    expect(sim.current).toBeNull();
  });

  it('divertissement critique → il regarde la télé', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.divertissement = 8;

    step(state, 1);
    expect(sim.current !== null || sim.pending !== null).toBe(true);

    jouerJusquInactif(state, 400);
    expect(sim.besoins.divertissement).toBeGreaterThan(60);
  });

  it('le joueur garde la main : une file en cours bloque l’autonomie', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.faim = 5; // urgent…
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-wc', actionId: 'toilettes' });
    step(state, 1);
    // …mais l’action du joueur (WC) part en premier, pas de double file
    expect(sim.queue).toHaveLength(0);
    expect(sim.pending?.actionId).toBe('toilettes');
  });

  it('toutes les règles référencent des objets et actions existants', () => {
    const objects = createInitialState(1).objects;
    for (const rule of AUTO_RULES) {
      const choice = chooseAutoAction(
        { ...initialNeeds(), [rule.need]: rule.threshold - 1 },
        objects,
      );
      expect(choice, `${rule.need} → ${rule.typeId}`).not.toBeNull();
      expect(choice!.actionId).toBe(rule.actionId);
    }
  });
});

describe('grâce joueur (hold autonomie)', () => {
  it('après une annulation, l’autonomie reste en retrait60 min', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.faim = 5;
    apply(state, { type: 'cancelActions', simId: 'sim-1' });
    step(state, 10); // toujours affamé, mais le joueur a dit non
    expect(sim.current).toBeNull();
    expect(sim.queue).toHaveLength(0);
    expect(sim.pending).toBeNull();
    // Après l'expiration de la grâce, il reprend tout seul
    step(state, AUTO_HOLD_MINUTES + 1);
    expect(sim.current !== null || sim.pending !== null || sim.queue.length > 0).toBe(true);
  });

  it('un déplacement joueur suspend aussi l’autonomie', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.faim = 5;
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 5, z: 5 });
    jouerJusquInactif(state, 600); // marche jusqu'à destination
    expect(sim.path).toHaveLength(0);
    expect(sim.current).toBeNull(); // affamé mais en grâce : pas de reprise
    expect(sim.queue).toHaveLength(0);
  });
});
