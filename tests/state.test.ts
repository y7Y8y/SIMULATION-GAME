import { describe, expect, it } from 'vitest';
import {
  addMoodlet,
  dominantEmotion,
  expireMoodlets,
  needsMoodlet,
  refreshMood,
  type Moodlet,
} from '../src/sim/mood';
import { initialNeeds } from '../src/sim/needs';
import {
  apply,
  createInitialState,
  findSim,
  SAVE_VERSION,
  step,
  type GameState,
} from '../src/sim/state';
import { deserializeState, serializeState } from '../src/sim/serialize';

describe('émotions & moodlets', () => {
  it('dominante : plus gros total', () => {
    const list: Moodlet[] = [
      { emotion: 'triste', intensity: 3, source: 'a' },
      { emotion: 'inspire', intensity: 5, source: 'b' },
    ];
    expect(dominantEmotion(list)).toBe('inspire');
  });

  it("dominante : à égalité, l'émotion positive l'emporte", () => {
    const list: Moodlet[] = [
      { emotion: 'colere', intensity: 4, source: 'a' },
      { emotion: 'confiant', intensity: 4, source: 'b' },
    ];
    expect(dominantEmotion(list)).toBe('confiant');
  });

  it('aucun moodlet → bien', () => {
    expect(dominantEmotion([])).toBe('bien');
  });

  it('expiration des moodlets', () => {
    const list: Moodlet[] = [
      { emotion: 'content', intensity: 2, expiresAt: 100, source: 'a' },
      { emotion: 'triste', intensity: 2, source: 'b' },
    ];
    expireMoodlets(list, 99);
    expect(list).toHaveLength(2);
    expireMoodlets(list, 101);
    expect(list).toHaveLength(1);
    expect(list[0]!.source).toBe('b');
  });

  it('un moodlet de même source remplace le précédent', () => {
    const list: Moodlet[] = [];
    addMoodlet(list, { emotion: 'content', intensity: 1, source: 'x' }, 0);
    addMoodlet(list, { emotion: 'content', intensity: 3, source: 'x' }, 0);
    expect(list).toHaveLength(1);
    expect(list[0]!.intensity).toBe(3);
  });

  it("un moodlet déjà expiré à l'ajout n'est pas inséré", () => {
    const list: Moodlet[] = [];
    addMoodlet(list, { emotion: 'content', intensity: 2, expiresAt: 50, source: 'y' }, 60);
    expect(list).toHaveLength(0);
  });

  it('un besoin rouge génère un moodlet malaise', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    sim.besoins.faim = 5;
    sim.emotion = refreshMood(sim.besoins, sim.moodlets, state.timeMinutes, 50);
    expect(sim.emotion).toBe('malaise');
  });

  it('malaise = besoins physiques seulement, intensité selon la gravité (étape1)', () => {
    const n = initialNeeds();
    n.faim = 12; // rouge (<15) mais pas critique
    let m = needsMoodlet(n, 0);
    expect(m?.emotion).toBe('malaise');
    expect(m?.intensity).toBe(3);
    n.faim = 5; // rouge profond (<10)
    m = needsMoodlet(n, 0);
    expect(m?.intensity).toBe(4);
    // Jaune (≥15) : pas encore de malaise (« remplis le jaune pour prévenir »).
    const nJaune = initialNeeds();
    nJaune.faim = 20;
    expect(needsMoodlet(nJaune, 0)).toBeUndefined();
    // Social bas seul → PAS de malaise (TS4 : Uncomfortable vient de faim,
    // vessie, hygiène, énergie — pas social ni divertissement).
    const n2 = initialNeeds();
    n2.social = 4;
    expect(needsMoodlet(n2, 0)).toBeUndefined();
    // Hors rouge → le malaise disparaît.
    const n3 = initialNeeds();
    n3.vessie = 45;
    expect(needsMoodlet(n3, 0)).toBeUndefined();
  });

  it('tous besoins élevés → content', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    for (const k of Object.keys(sim.besoins) as (keyof typeof sim.besoins)[]) {
      sim.besoins[k] = 95;
    }
    sim.emotion = refreshMood(sim.besoins, sim.moodlets, state.timeMinutes, 50);
    expect(sim.emotion).toBe('content');
  });
});

describe('GameState : commandes et step', () => {
  it('une journée simulée conserve les invariants', () => {
    const state = createInitialState(42);
    // 24 h de jeu en minutes, par pas de 5 minutes.
    for (let i = 0; i < 24 * 60; i += 5) step(state, 5);
    expect(state.timeMinutes).toBe(24 * 60);
    expect(state.clock.day).toBe(2);
    const sim = findSim(state, 'sim-1')!;
    for (const k of Object.keys(sim.besoins) as (keyof typeof sim.besoins)[]) {
      expect(sim.besoins[k]).toBeGreaterThanOrEqual(0);
      expect(sim.besoins[k]).toBeLessThanOrEqual(100);
    }
    // M1.5 : l'autonomie le secourt (manger/wc/douche) → faim jouable ;
    // en revanche le social n'a pas encore d'objet (voisins/conversations = M5) :
    // il reste seul sous le seuil de 25. Étape1 : le malaise ne vient QUE
    // des besoins physiques — le social bas ne le déclenche plus (sa
    // Tristesse viendra avec l'étape émotions, cahier §3).
    expect(sim.besoins.faim).toBeGreaterThan(25);
    expect(sim.besoins.social).toBeLessThan(25);
    expect(sim.emotion).not.toBe('malaise');
  });

  it('setSpeed est la seule voie pour changer la vitesse', () => {
    const state = createInitialState(1);
    apply(state, { type: 'setSpeed', speed: 0 });
    expect(state.speed).toBe(0);
    apply(state, { type: 'setSpeed', speed: 3 });
    expect(state.speed).toBe(3);
  });

  it('un identifiant de Sim inconnu est ignoré sans planter', () => {
    const state = createInitialState(1);
    apply(state, { type: 'moveSimTo', simId: 'inconnu', x: 5, z: 5 });
    apply(state, { type: 'enqueueAction', simId: 'inconnu', objectId: 'o-frigo', actionId: 'manger' });
    apply(state, { type: 'cancelActions', simId: 'inconnu' });
    expect(state.sims).toHaveLength(1);
    expect(state.sims[0]!.path).toHaveLength(0);
  });

  it('état sérialisable (snapshot de sauvegarde)', () => {
    const state = createInitialState(7);
    step(state, 120);
    const json = JSON.stringify(state);
    const restored = JSON.parse(json) as GameState;
    expect(restored.version).toBe(state.version);
    expect(restored.sims[0]!.besoins).toEqual(state.sims[0]!.besoins);
    expect(restored.timeMinutes).toBe(120);
  });

  it('step(0) ou négatif ne change rien', () => {
    const state = createInitialState(1);
    const before = JSON.stringify(state);
    step(state, 0);
    step(state, -10);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('moveSimTo : déplacement progressif et arrivée exacte', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 8, z: 4 });
    expect(sim.targetX).toBe(8);
    const startX = sim.x;
    step(state, 0.5); // fraction de minute : avance sans dépassement
    expect(sim.x).toBeGreaterThan(startX);
    expect(sim.x).toBeLessThan(8);
    for (let i = 0; i < 60; i++) step(state, 1); // largement le temps d'arriver
    expect(sim.x).toBe(8);
    expect(sim.z).toBe(4);
    expect(sim.targetX).toBeNull();
  });

  it('moveSimTo : le Sim ne marche pas en pause', () => {
    const state = createInitialState(1);
    apply(state, { type: 'setSpeed', speed: 0 });
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: -10, z: -10 });
    const sim = findSim(state, 'sim-1')!;
    const x0 = sim.x;
    step(state, 0); // la boucle n'appelle pas step en pause
    expect(sim.x).toBe(x0);
    expect(sim.targetX).toBe(-10); // la commande reste en attente
  });

  it('moveSimTo est borné aux limites du lot', () => {
    const state = createInitialState(1);
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 999, z: -999 });
    const sim = findSim(state, 'sim-1')!;
    expect(sim.targetX).toBeLessThanOrEqual(15.2);
    expect(sim.targetZ).toBeGreaterThanOrEqual(-15.2);
  });

  it('la marche est linéaire (indépendante du fractionnement)', () => {
    const a = createInitialState(1);
    const b = createInitialState(1);
    apply(a, { type: 'moveSimTo', simId: 'sim-1', x: 10, z: 4 });
    apply(b, { type: 'moveSimTo', simId: 'sim-1', x: 10, z: 4 });
    step(a, 3);
    step(b, 1);
    step(b, 1);
    step(b, 1);
    expect(findSim(a, 'sim-1')!.x).toBeCloseTo(findSim(b, 'sim-1')!.x, 10);
  });

  it('moveSimTo : plusieurs déplacements programmés, la ✕ retire le bon', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 8, z: 4 });
    expect(sim.path.length).toBeGreaterThan(0); // le1er est en marche
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: -8, z: -5 });
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 0, z: -10 });
    expect(sim.queue).toHaveLength(2); // les2 suivants sont programmés
    expect(sim.targetX).toBe(8); // le trajet en cours n'est pas touché
    apply(state, { type: 'removeQueuedMove', simId: 'sim-1', x: -8, z: -5 });
    expect(sim.queue).toHaveLength(1);
    const seul = sim.queue[0]!;
    expect('move' in seul ? seul.move.z : null).toBe(-10); // le2e intact
  });

  it('moveSimTo : avec une action en file, le tap sol AJOUTE le déplacement', () => {
    const state = createInitialState(1);
    const sim = findSim(state, 'sim-1')!;
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: 8, z: 4 });
    expect(sim.path.length).toBeGreaterThan(0);
    apply(state, { type: 'enqueueAction', simId: 'sim-1', objectId: 'o-frigo', actionId: 'manger' });
    expect(sim.queue).toHaveLength(1); // « manger » en file pendant la marche
    apply(state, { type: 'moveSimTo', simId: 'sim-1', x: -8, z: -5 });
    // Le trajet en cours continue ; le NOUVEL ordre rejoint la file.
    expect(sim.queue).toHaveLength(2);
    expect('move' in sim.queue[1]!).toBe(true);
    expect(sim.targetX).toBe(8); // pas de redirection
  });
});

describe('foyer à deux Sims', () => {
  it('crée deux membres distincts avec focus par défaut', () => {
    const state = createInitialState(7, 'Alex', 2);
    expect(state.sims).toHaveLength(2);
    expect(state.sims[0]!.nom).toBe('Alex');
    expect(state.sims[1]!.nom).not.toBe('Alex');
    expect(state.sims[1]!.id).toBe('sim-2');
    expect(state.sims[1]!.traits).toHaveLength(3);
    expect(state.focus).toBe('sim-1');
    // Le mode un Sim (tests, anciennes sauvegardes) reste intact.
    expect(createInitialState(7).sims).toHaveLength(1);
  });

  it('setFocus bascule le focus (id inconnu ignoré)', () => {
    const state = createInitialState(7, 'Alex', 2);
    apply(state, { type: 'setFocus', simId: 'sim-2' });
    expect(state.focus).toBe('sim-2');
    apply(state, { type: 'setFocus', simId: 'inconnu' });
    expect(state.focus).toBe('sim-2');
  });

  it('deux Sims ne partagent jamais le même objet en même temps', () => {
    const state = createInitialState(7, 'Alex', 2);
    for (const s of state.sims) s.besoins.faim = 5;
    for (let i = 0; i < 300; i++) {
      step(state, 10);
      const pris = state.sims.map((s) => s.current?.objectId).filter((x): x is string => !!x);
      expect(new Set(pris).size).toBe(pris.length); // verrou d'objet respecté
    }
    // La file se libère : les deux ont fini par manger.
    const mange = state.sims.filter((s) => s.recentActions.includes('manger'));
    expect(mange).toHaveLength(2);
  });

  it('la sauvegarde garde les deux Sims et le focus', () => {
    const state = createInitialState(3, 'Alex', 2);
    apply(state, { type: 'setFocus', simId: 'sim-2' });
    const back = deserializeState(serializeState(state));
    expect(back?.sims).toHaveLength(2);
    expect(back?.focus).toBe('sim-2');
    expect(back?.sims[1]!.nom).toBe(state.sims[1]!.nom);
  });
});

describe('fondations F1 foyer / F2 âge', () => {
  it('nouveau jeu : foyer joueur avec membres, fonds et vie adulte', () => {
    const state = createInitialState(5, 'Alex', 2);
    expect(state.households).toHaveLength(1);
    const h = state.households[0]!;
    expect(h.id).toBe(state.playerHouseholdId);
    expect(h.membres).toEqual(['sim-1', 'sim-2']);
    expect(h.fonds).toBe(20_000);
    expect(h.statut).toBe('joue');
    for (const s of state.sims) {
      expect(s.lifeStage).toBe('adulte');
      expect(s.naissanceMinutes).toBe(0);
    }
  });

  it('migration v1 : la vieille sauvegarde s’ouvre sans perte (relevée en version courante)', () => {
    const state = createInitialState(9, 'Alex', 2);
    apply(state, { type: 'setFocus', simId: 'sim-2' });
    // Fabrique une sauvegarde v1 : champs F1/F2 et focus absents.
    const v1 = JSON.parse(serializeState(state)) as Record<string, unknown>;
    v1.version = 1;
    delete v1.households;
    delete v1.playerHouseholdId;
    delete v1.focus;
    for (const sim of v1.sims as Record<string, unknown>[]) {
      delete sim.lifeStage;
      delete sim.naissanceMinutes;
    }
    const back = deserializeState(JSON.stringify(v1));
    expect(back).not.toBeNull();
    expect(back!.version).toBe(SAVE_VERSION); // v1 relevé en version courante
    expect(back!.focus).toBe('sim-1'); // défaut : premier Sim
    expect(back!.households[0]!.membres).toEqual(['sim-1', 'sim-2']);
    expect(back!.households[0]!.fonds).toBe(20_000);
    expect(back!.sims[0]!.lifeStage).toBe('adulte');
    expect(back!.sims[0]!.nom).toBe(state.sims[0]!.nom); // rien de perdu
    expect(back!.timeMinutes).toBe(state.timeMinutes);
  });

  it('roundtrip v2 : foyer et âges sont conservés', () => {
    const state = createInitialState(4, 'Alex', 2);
    state.sims[1]!.lifeStage = 'enfant';
    const back = deserializeState(serializeState(state));
    expect(back!.households).toEqual(state.households);
    expect(back!.sims[1]!.lifeStage).toBe('enfant');
  });
});
