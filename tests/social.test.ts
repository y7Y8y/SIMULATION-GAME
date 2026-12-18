import { describe, expect, it } from 'vitest';
import { apply, createInitialState, findSim, step } from '../src/sim/state';
import { deserializeState, serializeState } from '../src/sim/serialize';
import {
  CATEGORIES,
  SOCIAL_ACTIONS,
  actionDebloquee,
  getRelation,
  palier,
  pairKey,
  socialDelta,
} from '../src/sim/relations';

const discuter = SOCIAL_ACTIONS.find((a) => a.id === 'discuter')!;

describe('R1 · relations', () => {
  it('paliers : inconnu → connaissance → ami → ami proche → partenaire / ennemi', () => {
    expect(palier(undefined)).toBe('inconnu');
    expect(palier({ amitie: 10, romance: 0 })).toBe('connaissance');
    expect(palier({ amitie: 40, romance: 0 })).toBe('ami');
    expect(palier({ amitie: 75, romance: 0 })).toBe('ami proche');
    expect(palier({ amitie: 10, romance: 80 })).toBe('partenaire');
    expect(palier({ amitie: -70, romance: 0 })).toBe('ennemi');
    // clé de paire symétrique
    expect(pairKey('sim-2', 'sim-1')).toBe(pairKey('sim-1', 'sim-2'));
  });

  it('issue déterministe : sociable amplifie, joyeux rehausse, colère blesse', () => {
    expect(socialDelta(discuter, [], 'ennuyeux').amitie).toBe(6); // neutre
    expect(socialDelta(discuter, ['sociable'], 'ennuyeux').amitie).toBe(8); // ×1.4
    expect(socialDelta(discuter, [], 'bien').amitie).toBe(7); // ×1.2
    expect(socialDelta(discuter, ['sociable'], 'bien').amitie).toBe(10); // ×1.4×1.2
    const dispute = SOCIAL_ACTIONS.find((a) => a.id === 'seDisputer')!;
    expect(socialDelta(dispute, [], 'ennuyeux').amitie).toBe(-14);
    expect(socialDelta(dispute, [], 'colere').amitie).toBe(-18); // ×1.3
  });

  it('socialInteract : paire créée, bornes respectées (clamp à −100)', () => {
    const state = createInitialState(11, 'Alex', 2);
    // Désactive l'autonomie sociale pour ne tester que le clamp joueur.
    for (const s of state.sims) s.socialHoldUntil = 1e9;
    for (let i = 0; i < 30; i++) {
      apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'seDisputer' });
      step(state, 30); // laisse la conversation se terminer
    }
    const rel = getRelation(state.relationships, 'sim-1', 'sim-2');
    expect(rel).toBeDefined();
    expect(rel!.amitie).toBe(-100); // jamais en dessous
    expect(palier(rel)).toBe('ennemi');
    // une seule entrée pour la paire (symétrie)
    expect(Object.keys(state.relationships)).toHaveLength(1);
  });

  it('multitâche : parler ne coupe PAS l’action en cours', () => {
    const state = createInitialState(11, 'Alex', 2);
    const sim = findSim(state, 'sim-1')!;
    sim.current = { objectId: 'o-frigo', actionId: 'manger', remaining: 10, total: 60 };
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    expect(sim.current?.actionId).toBe('manger'); // il mange EN parlant
    expect(sim.social?.actionId).toBe('discuter');
    expect(findSim(state, 'sim-2')!.social?.autreId).toBe('sim-1');
    expect(sim.moodlets.some((m) => m.source === 'social:discuter')).toBe(true);
  });

  it('file de discussions : le second ordre part en attente, puis joue', () => {
    const state = createInitialState(11, 'Alex', 2);
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    const avant = { ...getRelation(state.relationships, 'sim-1', 'sim-2')! };
    apply(state, { type: 'socialInteract', actorId: 'sim-2', targetId: 'sim-1', actionId: 'seDisputer' });
    // Pas encore joué (l'un est en conversation) → EN FILE dans la file
    // commune, effet inchangé — une discussion est une action comme les autres.
    expect(getRelation(state.relationships, 'sim-1', 'sim-2')).toEqual(avant);
    expect(findSim(state, 'sim-2')!.queue).toEqual([
      { social: { actionId: 'seDisputer', targetId: 'sim-1' } },
    ]);
    // Auto-interaction toujours interdite (ni file, ni effet).
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-1', actionId: 'discuter' });
    expect(findSim(state, 'sim-1')!.queue).toHaveLength(0);
    step(state, 30); // discuter (25 min) se termine → la dispute démarre
    expect(findSim(state, 'sim-2')!.social?.actionId).toBe('seDisputer');
    expect(findSim(state, 'sim-2')!.queue).toHaveLength(0);
    expect(getRelation(state.relationships, 'sim-1', 'sim-2')!.amitie).toBeLessThan(avant.amitie);
  });

  it('la file de discussions survit à la sauvegarde', () => {
    const state = createInitialState(5, 'Alex', 2);
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'plaisanter' });
    const back = deserializeState(serializeState(state));
    expect(back!.sims[0]!.social?.actionId).toBe('discuter');
    expect(back!.sims[0]!.queue).toEqual([
      { social: { actionId: 'plaisanter', targetId: 'sim-2' } },
    ]);
    expect(back!.version).toBe(4);
  });

  it('migration v2 → v4 : l’ancienne file de discussions rejoint la file commune', () => {
    const state = createInitialState(5, 'Alex', 2);
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'plaisanter' });
    // Sauvegarde v2 fabriquée à la main : socialQueue HORS file commune.
    const v2 = JSON.parse(serializeState(state)) as {
      version: number;
      sims: { socialQueue?: unknown; queue?: unknown }[];
    };
    v2.version = 2;
    v2.sims[0]!.socialQueue = [{ actionId: 'plaisanter', targetId: 'sim-2' }];
    v2.sims[0]!.queue = [];
    const back = deserializeState(JSON.stringify(v2));
    expect(back).not.toBeNull();
    expect(back!.version).toBe(4);
    expect(back!.sims[0]!.social?.actionId).toBe('discuter');
    expect(back!.sims[0]!.queue).toEqual([
      { social: { actionId: 'plaisanter', targetId: 'sim-2' } },
    ]);
    expect(back!.sims[0]).not.toHaveProperty('socialQueue');
  });

  it('annuler la conversation : les deux Sims sortent, effets conservés', () => {
    const state = createInitialState(11, 'Alex', 2);
    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });
    const relApresLancement = { ...getRelation(state.relationships, 'sim-1', 'sim-2')! };
    expect(findSim(state, 'sim-1')!.social).not.toBeNull();
    apply(state, { type: 'cancelSocial', simId: 'sim-1' });
    expect(findSim(state, 'sim-1')!.social).toBeNull();
    expect(findSim(state, 'sim-2')!.social).toBeNull();
    // Les effets déjà joués restent (comme une action annulée en cours).
    expect(getRelation(state.relationships, 'sim-1', 'sim-2')).toEqual(relApresLancement);
    // Re-lançable juste après.
    apply(state, { type: 'socialInteract', actorId: 'sim-2', targetId: 'sim-1', actionId: 'discuter' });
    expect(findSim(state, 'sim-2')!.social?.autreId).toBe('sim-1');
  });

  it('cancelSocial sans conversation = no-op (jamais de crash)', () => {
    const state = createInitialState(11, 'Alex', 2);
    apply(state, { type: 'cancelSocial', simId: 'sim-1' });
    expect(findSim(state, 'sim-1')!.social).toBeNull();
    expect(findSim(state, 'sim-2')!.social).toBeNull();
    apply(state, { type: 'cancelSocial', simId: 'inexistant' });
    expect(state.sims).toHaveLength(2);
  });

  it('paliers débloquent les interactions (§1 : ils ouvrent des interactions)', () => {
    expect(actionDebloquee('discuter', undefined)).toBeNull();
    expect(actionDebloquee('plaisanter', undefined)).toBeNull();
    expect(actionDebloquee('seDisputer', undefined)).toBeNull();
    expect(actionDebloquee('complimenter', undefined)).toBe('connaissance');
    expect(actionDebloquee('complimenter', { amitie: 5, romance: 0 })).toBeNull();
    expect(actionDebloquee('caliner', { amitie: 10, romance: 0 })).toBe('ami');
    expect(actionDebloquee('caliner', { amitie: 35, romance: 0 })).toBeNull();
    expect(actionDebloquee('caliner', { amitie: 0, romance: 35 })).toBeNull();
  });

  it('la cible réceptionne : humeur et traits de l’autre changent l’issue', () => {
    expect(socialDelta(discuter, [], 'ennuyeux').amitie).toBe(6); // sans info cible
    expect(socialDelta(discuter, [], 'ennuyeux', [], 'triste').amitie).toBe(4); // ×0.7
    expect(socialDelta(discuter, [], 'ennuyeux', [], 'bien').amitie).toBe(7); // ×1.15
    expect(socialDelta(discuter, [], 'ennuyeux', ['sociable'], 'ennuyeux').amitie).toBe(7); // ×1.2
    const dispute = SOCIAL_ACTIONS.find((a) => a.id === 'seDisputer')!;
    expect(socialDelta(dispute, [], 'ennuyeux', ['nerveux'], 'ennuyeux').amitie).toBe(-18); // ×1.3
  });

  // ADAPTÉ (spec mobile carte sociale) : l'ancienne spec «5 actions en4
  // familles,3 max » devient «5 onglets (Amical, Drôle, Romantique,
  // Méchant, Farces),3 interactions ouvertes +1 en cadenas par onglet ».
  it('catégories :20 actions rangées en5 familles,3 ouvertes + 1 cadenas par onglet', () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual([
      'amical',
      'drole',
      'romantique',
      'mechant',
      'farces',
    ]);
    for (const c of CATEGORIES) {
      const n = SOCIAL_ACTIONS.filter((a) => a.categorie === c.id).length;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(4);
    }
    expect(SOCIAL_ACTIONS.every((a) => CATEGORIES.some((c) => c.id === a.categorie))).toBe(true);
  });

  it('24 h simulées : ils s’abordent seuls et la relation évolue cohéremment', () => {
    const state = createInitialState(11, 'Alex', 2);
    for (let i = 0; i < 24; i++) {
      step(state, 60);
      // Invariant à chaque pas : les conversations vont par paires.
      const a = state.sims[0]!.social;
      const b = state.sims[1]!.social;
      expect(!!a).toBe(!!b);
      if (a && b) {
        expect(a.autreId).toBe('sim-2');
        expect(b.autreId).toBe('sim-1');
      }
      // Jamais deux Sims sur le même objet non plus (verrou R1/M2).
      const pris = state.sims.map((s) => s.current?.objectId).filter((x): x is string => !!x);
      expect(new Set(pris).size).toBe(pris.length);
    }
    const rel = getRelation(state.relationships, 'sim-1', 'sim-2');
    expect(rel).toBeDefined();
    expect(rel!.amitie).toBeGreaterThanOrEqual(60); //12 discuter × +6
    expect(palier(rel)).toBe('ami proche');
  });
});
