import { describe, expect, it } from 'vitest';
import { buildNav, findPath, GRID_SIZE, nearestWalkable } from '../src/sim/nav';
import { DEFAULT_OBJECTS, HOUSE, findObjectType, findPlaced } from '../src/sim/objects';

const nav = buildNav(DEFAULT_OBJECTS);

describe('grille de navigation', () => {
  it('les limites du lot sont bloquées', () => {
    expect(nav.isWalkable(15.9, 0)).toBe(false);
    expect(nav.isWalkable(-15.9, 0)).toBe(false);
    expect(nav.isWalkable(0, 15.9)).toBe(false);
    expect(nav.isWalkable(0, 0)).toBe(true);
  });

  it('les murs de la maison bloquent, l’intérieur est libre', () => {
    // Mur arrière (centre de cellule dans la bande de mur)
    expect(nav.isWalkable(-6, -7.25)).toBe(false);
    // Mur droit
    expect(nav.isWalkable(-2.75, -5)).toBe(false);
    // Juste à l'extérieur du mur droit : bloqué — marge du corps (0,34) :
    // le Sim ne doit jamais longer le mur de plus près (correctif « fonce
    // sur la maison »).
    expect(nav.isWalkable(-2.25, -5)).toBe(false);
    // La cellule suivante, avec la marge respectée, est libre :
    expect(nav.isWalkable(-1.75, -5)).toBe(true);
    // Intérieur (cœur de la pièce)
    expect(nav.isWalkable(-6, -5)).toBe(true);
  });

  it('la porte est un passage valide (de l’extérieur vers l’intérieur)', () => {
    expect(nav.isWalkable(-6, -2.25)).toBe(true); // devanture
    expect(nav.isWalkable(-6, -2.75)).toBe(true); // dans l’ouverture
    expect(nav.isWalkable(-6, -3.25)).toBe(true); // seuil intérieur
  });

  it('les meubles bloquent le passage', () => {
    expect(nav.isWalkable(-8.5, -6.4)).toBe(false); // centre du lit
    expect(nav.isWalkable(-3.3, -6.9)).toBe(false); // centre du frigo
    expect(nav.isWalkable(4.8, 9.6)).toBe(false); // banc
  });

  it('chaque point d’usage est marchable et atteignable depuis le jardin', () => {
    const from = { x: 2, z: 4 };
    for (const obj of DEFAULT_OBJECTS) {
      const type = findObjectType(obj.typeId);
      if (type.actions.length === 0) continue;
      expect(nav.isWalkable(obj.use.x, obj.use.z), `${obj.id} usage marchable`).toBe(true);
      const path = findPath(nav, from, { x: obj.use.x, z: obj.use.z });
      expect(path.length, `${obj.id} atteignable`).toBeGreaterThan(0);
      const last = path[path.length - 1]!;
      expect(Math.hypot(last.x - obj.use.x, last.z - obj.use.z)).toBeLessThan(0.001);
    }
  });

  it('un chemin intérieur passe bien par la porte (pas à travers le mur)', () => {
    const path = findPath(nav, { x: 2, z: 4 }, { x: -8.5, z: -4.9 });
    expect(path.length).toBeGreaterThan(2);
    // Au moins un waypoint dans l’ouverture de porte
    const throughDoor = path.some((p) => p.x > -6.8 && p.x < -5.2 && p.z > -3.4 && p.z < -2.0);
    expect(throughDoor).toBe(true);
    // Aucun waypoint dans un mur
    for (const p of path) {
      expect(nav.isWalkable(p.x, p.z), `waypoint ${p.x},${p.z}`).toBe(true);
    }
  });

  it('faire le tour de la maison garde le corps du Sim des murs', () => {
    // Rayon du Sim =0,34 (AGENT_RADIUS) — tout waypoint extérieur doit
    // rester à cette distance du rectangle maison, sauf dans l'ouverture
    // de porte. Depuis l'extérieur, le chemin ne entre JAMAIS dedans.
    const R = 0.34;
    // Exempté seulement dans l'ouverture de porte (devant le front).
    const horsPorte = (p: { x: number; z: number }): boolean =>
      p.x < HOUSE.doorX1 || p.x > HOUSE.doorX2 || p.z < HOUSE.z2 - 0.5 || p.z > HOUSE.z2 + 0.5;
    const distanceMaison = (p: { x: number; z: number }): number => {
      const dx = Math.max(HOUSE.x1 - p.x, 0, p.x - HOUSE.x2);
      const dz = Math.max(HOUSE.z1 - p.z, 0, p.z - HOUSE.z2);
      return Math.hypot(dx, dz);
    };
    const inside = (p: { x: number; z: number }): boolean =>
      p.x > HOUSE.x1 && p.x < HOUSE.x2 && p.z > HOUSE.z1 && p.z < HOUSE.z2;

    const depuisJardin = [
      { x: -6, z: -9 },
      { x: -6, z: -10 },
      { x: -11, z: -5 },
      { x: 0, z: -9 },
    ];
    for (const cible of depuisJardin) {
      const goal = nearestWalkable(nav, cible.x, cible.z)!;
      const path = findPath(nav, { x: 2, z: 4 }, goal);
      expect(path.length, `atteignable ${cible.x},${cible.z}`).toBeGreaterThan(0);
      for (const p of path) {
        // Depuis le jardin : jamais à travers la maison.
        expect(inside(p), `pas de traversée ${p.x},${p.z}`).toBe(false);
        if (horsPorte(p)) {
          expect(distanceMaison(p), `marge ${p.x},${p.z}`).toBeGreaterThanOrEqual(R - 1e-6);
        }
      }
    }

    // Depuis l'intérieur : sortie par la porte, puis marge respectée dehors.
    const path = findPath(nav, { x: -8, z: -6 }, nearestWalkable(nav, -6, -9)!);
    expect(path.length).toBeGreaterThan(0);
    const passePorte = path.some((p) => p.x > -6.5 && p.x < -5.5 && p.z > -3.4 && p.z < -2.0);
    expect(passePorte).toBe(true);
    for (const p of path) {
      if (!inside(p) && horsPorte(p)) {
        expect(distanceMaison(p), `marge ext ${p.x},${p.z}`).toBeGreaterThanOrEqual(R - 1e-6);
      }
    }
  });

  it('destination invalide → aucun chemin', () => {
    expect(findPath(nav, { x: 2, z: 4 }, { x: -8.5, z: -6.4 })).toEqual([]); // dans le lit
    expect(findPath(nav, { x: 2, z: 4 }, { x: 30, z: 30 })).toEqual([]); // hors lot
  });

  it('même position → chemin trivial', () => {
    const path = findPath(nav, { x: 2, z: 4 }, { x: 2, z: 4 });
    expect(path.length).toBe(1);
    expect(path[0]!.x).toBeCloseTo(2);
    expect(path[0]!.z).toBeCloseTo(4);
  });

  it('la grille est bien dimensionnée', () => {
    expect(GRID_SIZE).toBe(64);
    expect(nav.blocked.length).toBe(GRID_SIZE * GRID_SIZE);
  });
});

describe('objets du catalogue', () => {
  it('tous les types référencés existent', () => {
    for (const obj of DEFAULT_OBJECTS) {
      expect(() => findObjectType(obj.typeId)).not.toThrow();
      expect(findPlaced(DEFAULT_OBJECTS, obj.id)).toBe(obj);
    }
  });

  it('les actions référencées existent sur chaque objet interactif', () => {
    const interactifs = DEFAULT_OBJECTS.filter((o) => findObjectType(o.typeId).actions.length > 0);
    expect(interactifs.length).toBeGreaterThanOrEqual(6);
    for (const o of interactifs) {
      expect(findObjectType(o.typeId).actions.length).toBeGreaterThan(0);
    }
  });
});

describe('corps du Sim dans l’ouverture de porte', () => {
  it('aucun waypoint ne fait traverser le mur (corps ±0.34 dans le cadre)', () => {
    const path = findPath(nav, { x: 2, z: 4 }, { x: -8.5, z: -4.9 });
    expect(path.length).toBeGreaterThan(2);
    for (const p of path) {
      // Uniquement dans l'épaisseur du mur avant (cellule z = −2.75)
      if (p.z > -2.9 && p.z < -2.5) {
        expect(p.x - 0.34, `bord gauche à ${p.x}`).toBeGreaterThan(-6.67);
        expect(p.x + 0.34, `bord droit à ${p.x}`).toBeLessThan(-5.33);
      }
    }
  });

  it('les seules cellules marchables du mur avant sont dans le cadre', () => {
    for (let i = 0; i < GRID_SIZE; i++) {
      const x = -16 + (i + 0.5) * 0.5;
      if (x < -9.5 || x > -2.5) continue;
      if (nav.isWalkable(x, -2.75)) {
        expect(x - 0.34, `cellule mur ${x}`).toBeGreaterThan(-6.67);
        expect(x + 0.34, `cellule mur ${x}`).toBeLessThan(-5.33);
      }
    }
  });
});
