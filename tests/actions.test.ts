import { describe, expect, it } from 'vitest';
import {
  apply,
  createInitialState,
  findSim,
  SAVE_VERSION,
  step,
} from '../src/sim/state';
import { deserializeState, serializeState } from '../src/sim/serialize';

function jouer(state: ReturnType<typeof createInitialState>, minutes: number): void {
  const pas = 1;
  for (let t = 0; t < minutes; t += pas) step(state, pas);
}

/** Avance tant qu'il se passe quelque chose (trajet/file/action), jusqu'à
 *  l'inactivité ou `maxMinutes` — permet de tester juste après une action. */
function jusquFin(state: ReturnType<typeof createInitialState>, maxMinutes: number): void {
  const sim = findSim(state, 'sim-1')!;
  let elapsed = 0;
  while (elapsed < maxMinutes) {
    const actif = sim.current !== null || sim.pending !== null || sim.path.length > 0 || sim.queue.length > 0;
    if (!actif) break;
    step(state, 1);
    elapsed += 1;
  }
}

describe('actions sur les objets', () => {
  it('manger au frigo : le Sim y va, l’action dure30 min, la faim remonte', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    const faim0 = sim.besoins.faim;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    expect(sim.queue.length + (sim.pending ? 1 : 0) + (sim.current ? 1 : 0)).toBe(1);

    jusquFin(state, 240); // trajet + repas de30 min, puis inactivité

    expect(sim.current).toBeNull();
    expect(sim.pending).toBeNull();
    expect(sim.queue).toHaveLength(0);
    // Gain net : +45 sur30 min moins la décroissance pendant tout le trajet
    expect(sim.besoins.faim).toBeGreaterThanOrEqual(Math.min(100, faim0 + 35));
    expect(sim.besoins.faim).toBeLessThanOrEqual(100);
    expect(Math.hypot(sim.x - -3.3, sim.z - -6.0)).toBeLessThan(1.0);
  });

  it('file d’attente : deux actions s’enchaînent dans l’ordre', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-wc', actionId: 'toilettes' });
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    expect(sim.queue.length).toBe(1); // la première est passée en pending

    jusquFin(state, 300); // WC puis frigo, dans l'ordre

    expect(sim.current).toBeNull();
    expect(sim.queue).toHaveLength(0);
    // WC : +100 (plafond) puis décroissance pendant le repas suivant
    expect(sim.besoins.vessie).toBeGreaterThanOrEqual(95);
    expect(sim.besoins.faim).toBeGreaterThan(70); // frigo: +45 depuis ~80
  });

  it('annuler vide tout (file, attente, chemin)', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-lit', actionId: 'dormir' });
    apply(state, { type: 'cancelActions', simId: 'sim-1' });
    expect(sim.current).toBeNull();
    expect(sim.pending).toBeNull();
    expect(sim.queue).toHaveLength(0);
    expect(sim.path).toHaveLength(0);
    expect(sim.targetX).toBeNull();
  });

  it('un tap au sol ne coupe pas l’action en cours (Go Here Sims 4)', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-lit', actionId: 'dormir' });
    for (let i = 0; i < 300 && !sim.current; i++) step(state, 1);
    expect(sim.current).not.toBeNull(); // sieste en cours
    const restant = sim.current!.remaining;
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 5, z: 5 });
    // Le déplacement rejoint la file : rien n’est coupé.
    expect(sim.current).not.toBeNull();
    expect(sim.current!.remaining).toBe(restant);
    expect(sim.queue).toHaveLength(1);
    expect(sim.path).toHaveLength(0);
  });

  it('le déplacement attend l’action puis s’exécute en dernier', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    // Isolement : ce test porte sur l'ORDRE de file, pas sur l'IA — sans
    // cela, un trait (M2) enclenche une action autonome après le
    // déplacement et le Sim s'éloigne du point visé.
    sim.traits = [];
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-lit', actionId: 'dormir' });
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 5, z: 5 });
    expect(sim.pending).not.toBeNull(); // toujours en route vers le lit
    expect(sim.queue).toHaveLength(2); // manger + déplacement
    jusquFin(state, 2000);
    expect(sim.queue).toHaveLength(0);
    expect(sim.current).toBeNull();
    expect(sim.path).toHaveLength(0);
    // Passé EN DERNIER (donc après manger) : le Sim est sur le point visé.
    expect(Math.hypot(sim.x - 5, sim.z - 5)).toBeLessThan(1.6);
  });

  it('un deuxième tap au sol PROGRAMME le déplacement suivant (pas de redirection)', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 8, z: 4 });
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: -8, z: -6 });
    expect(sim.queue).toHaveLength(1); // empilé, pas remplacé
    expect(sim.path.length).toBeGreaterThan(0); // le trajet en cours continue
    expect(sim.targetX).toBe(8);
    jusquFin(state, 600);
    expect(Math.hypot(sim.x - -8, sim.z - -6)).toBeLessThan(1.6); // y va ensuite
  });

  it('dormir restaure réellement l’énergie (420 min)', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.energie = 20;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-lit', actionId: 'dormir' });
    jusquFin(state, 700); // trajet + 420 min de sommeil
    expect(sim.current).toBeNull();
    expect(sim.besoins.energie).toBeGreaterThan(90);
  });

  it('pause : aucune action ne progresse', () => {
    const state = createInitialState(1);
    apply(state, { type: 'setSpeed', speed: 0 });
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-wc', actionId: 'toilettes' });
    const before = JSON.stringify({ x: sim.x, v: sim.besoins.vessie, c: sim.current });
    step(state, 0); // la boucle n’appelle pas step en pause
    expect(JSON.stringify({ x: sim.x, v: sim.besoins.vessie, c: sim.current })).toBe(before);
  });

  it('action inconnue ou objet inconnu : ignorée proprement', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-fantome', actionId: 'manger' });
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'voler' });
    expect(sim.queue).toHaveLength(0);
    expect(sim.pending).toBeNull();
  });
});

describe('sauvegarde (serialisation)', () => {
  it('aller-retour JSON conserve l’essentiel et reconstruit la navigation', () => {
    const state = createInitialState(42);
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    jouer(state, 15);
    const json = serializeState(state);
    expect(json).not.toContain('"nav"'); // la grille n’est pas sérialisée

    const restored = deserializeState(json);
    expect(restored).not.toBeNull();
    const r = restored!;
    expect(r.version).toBe(state.version);
    expect(r.timeMinutes).toBeCloseTo(state.timeMinutes);
    expect(r.clock).toEqual(state.clock);
    expect(r.sims[0]!.x).toBeCloseTo(state.sims[0]!.x, 5);
    expect(r.sims[0]!.besoins).toEqual(state.sims[0]!.besoins);
    expect(r.sims[0]!.path).toEqual(state.sims[0]!.path);
    expect(r.objects).toEqual(state.objects);
    // Navigation reconstruite et fonctionnelle
    expect(r.nav.isWalkable(-6, -5)).toBe(true);
    expect(r.nav.isWalkable(-6, -7.5)).toBe(false);
  });

  it('migration v3 → v4 : confort/environnement quittent les besoins sans erreur', () => {
    const state = createInitialState(3);
    const json = JSON.parse(serializeState(state)) as {
      version: number;
      sims: { besoins: Record<string, number>; wishes: unknown }[];
    };
    // Sauvegarde v3 fabriquée à la main : 8 besoins + un souhait qui vise
    // « confort » (la clé n'existe plus dans le cahier).
    json.version = 3;
    json.sims[0]!.besoins.confort = 42;
    json.sims[0]!.besoins.environnement = 77;
    json.sims[0]!.wishes = [
      { id: 'need:confort', label: 'Être bien installé', icon: 'lit', kind: 'need', target: 'confort' },
    ];
    const back = deserializeState(JSON.stringify(json));
    expect(back).not.toBeNull();
    expect(back!.version).toBe(SAVE_VERSION);
    const b = back!.sims[0]!.besoins;
    // Exactement les 6 clés du cahier, ni confort ni environnement.
    expect(Object.keys(b).sort()).toEqual([
      'divertissement',
      'energie',
      'faim',
      'hygiene',
      'social',
      'vessie',
    ]);
    // Les valeurs des 6 clés sont conservées.
    expect(b.faim).toBe(state.sims[0]!.besoins.faim);
    // Le souhait qui visait confort a été retiré, la liste régénérée.
    expect(back!.sims[0]!.wishes.every((w) => w.target !== 'confort')).toBe(true);
    expect(back!.sims[0]!.wishes.length).toBeGreaterThanOrEqual(3);
  });

  it('passWish : remplace un souhait sur-le-champ (croix TS4), gratuit', () => {
    const state = createInitialState(6);
    const sim = state.sims[0]!;
    expect(sim.wishes).toHaveLength(3); // toujours3 (cahier §2 étape2)
    const av = sim.wishes[0]!.id;
    apply(state, { type: 'passWish', simId: sim.id, wishId: av });
    expect(sim.wishes).toHaveLength(3);
    expect(sim.wishes.some((w) => w.id === av)).toBe(false);
    expect(sim.satisfaction).toBe(0); // « Passer » ne coûte ni ne rapporte
    // Un id inconnu ne change rien (commande atomique).
    const avant = JSON.stringify(sim.wishes.map((w) => w.id));
    apply(state, { type: 'passWish', simId: sim.id, wishId: 'need:inexistant' });
    expect(JSON.stringify(sim.wishes.map((w) => w.id))).toBe(avant);
  });

  it('un JSON corrompu est refusé sans planter', () => {
    expect(deserializeState('pas du json')).toBeNull();
    expect(deserializeState('{"version":999}')).toBeNull();
    expect(deserializeState('{"version":1,"sims":[],"objects":[],"seed":1,"timeMinutes":0}')).toBeNull();
    expect(deserializeState('{}')).toBeNull();
  });

  it('la partie reprend là où elle s’était arrêtée', () => {
    const state = createInitialState(7);
    jouer(state, 60 * 12); //12 h de jeu
    const restored = deserializeState(serializeState(state))!;
    expect(restored.clock.day).toBe(state.clock.day);
    expect(restored.clock.minuteOfDay).toBeCloseTo(state.clock.minuteOfDay);
    // La simulation continue sans erreur après restauration
    step(restored, 30);
    expect(restored.timeMinutes).toBeCloseTo(state.timeMinutes + 30);
  });
});

describe('annulation individuelle', () => {
  it('la ✕ annule l’action en cours seule : la file continue', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-lit', actionId: 'dormir' });
    expect(sim.current !== null || sim.pending !== null).toBe(true);

    apply(state, { type: 'cancelCurrentAction', simId: 'sim-1' });

    // La première est annulée : il ne reste QUE la seconde (pas tout vide).
    expect(sim.current).toBeNull();
    expect(sim.queue.length + (sim.pending ? 1 : 0)).toBe(1);
    // Elle finit par s'exécuter.
    let elapsed = 0;
    while (elapsed < 900 && (sim.current || sim.pending || sim.path.length || sim.queue.length)) {
      step(state, 1);
      elapsed += 1;
    }
    expect(sim.current).toBeNull();
    expect(sim.queue).toHaveLength(0);
  });

  it('retirer une pastille ne touche ni aux autres ni à l’action en cours', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-douche', actionId: 'seDoucher' });
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-lit', actionId: 'dormir' });

    apply(state, { type: 'removeQueuedAction', simId: 'sim-1', objectId: 'o-douche', actionId: 'seDoucher' });

    expect(sim.queue.some((q) => !('move' in q) && !('social' in q) && q.actionId === 'seDoucher')).toBe(false);
    expect(sim.queue.some((q) => !('move' in q) && !('social' in q) && q.actionId === 'dormir')).toBe(true);
    // L'action en cours (manger) n'a pas bougé.
    expect(sim.current !== null || sim.pending !== null).toBe(true);
    expect(sim.current?.actionId ?? sim.pending?.actionId).toBe('manger');
  });
});
