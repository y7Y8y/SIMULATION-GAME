/** Navigation : grille de marchabilité + A* (8 directions, sans coupe d'angle).
 *  Pur, testable en Node. Le lot fait32×32 unités, cellules de0,5 →64×64. */

import { HOUSE, OBJECT_TYPES, type PlacedObject, type ObjectType } from './objects';

export const CELL = 0.5;
export const GRID_MIN = -16;
export const GRID_SIZE = 64; // 64 × 0,5 =32 unités

/** Marge entre le centre du Sim et un obstacle (rayon du corps). */
const AGENT_RADIUS = 0.34;

export interface Vec2 {
  x: number;
  z: number;
}

function cellCenter(i: number): number {
  return GRID_MIN + (i + 0.5) * CELL;
}

function worldToCell(v: number): number {
  return Math.floor((v - GRID_MIN) / CELL);
}

function inGrid(i: number, j: number): boolean {
  return i >= 0 && i < GRID_SIZE && j >= 0 && j < GRID_SIZE;
}

export class NavGrid {
  /** true = bloqué */
  readonly blocked: Uint8Array;

  constructor(blocked: Uint8Array) {
    this.blocked = blocked;
  }

  isWalkable(x: number, z: number): boolean {
    const i = worldToCell(x);
    const j = worldToCell(z);
    if (!inGrid(i, j)) return false;
    return this.blocked[j * GRID_SIZE + i] === 0;
  }
}

function blockRect(
  blocked: Uint8Array,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): void {
  const i1 = Math.max(0, worldToCell(x1));
  const j1 = Math.max(0, worldToCell(z1));
  const i2 = Math.min(GRID_SIZE - 1, worldToCell(x2));
  const j2 = Math.min(GRID_SIZE - 1, worldToCell(z2));
  for (let j = j1; j <= j2; j++) {
    for (let i = i1; i <= i2; i++) {
      // Une cellule n'est bloquée que si son CENTRE est dans le rectangle élargi
      const cx = cellCenter(i);
      const cz = cellCenter(j);
      if (cx >= x1 && cx <= x2 && cz >= z1 && cz <= z2) blocked[j * GRID_SIZE + i] = 1;
    }
  }
}

function unblockRect(blocked: Uint8Array, x1: number, z1: number, x2: number, z2: number): void {
  const i1 = Math.max(0, worldToCell(x1));
  const j1 = Math.max(0, worldToCell(z1));
  const i2 = Math.min(GRID_SIZE - 1, worldToCell(x2));
  const j2 = Math.min(GRID_SIZE - 1, worldToCell(z2));
  for (let j = j1; j <= j2; j++) {
    for (let i = i1; i <= i2; i++) {
      const cx = cellCenter(i);
      const cz = cellCenter(j);
      if (cx >= x1 && cx <= x2 && cz >= z1 && cz <= z2) blocked[j * GRID_SIZE + i] = 0;
    }
  }
}

/** Construit la grille à partir des objets placés + maison + limites du lot. */
export function buildNav(objects: readonly PlacedObject[]): NavGrid {
  const blocked = new Uint8Array(GRID_SIZE * GRID_SIZE);

  // Hors lot (à l'intérieur de la clôture)
  for (let j = 0; j < GRID_SIZE; j++) {
    for (let i = 0; i < GRID_SIZE; i++) {
      const cx = cellCenter(i);
      const cz = cellCenter(j);
      if (Math.abs(cx) > 15.2 || Math.abs(cz) > 15.2) blocked[j * GRID_SIZE + i] = 1;
    }
  }

  // Maison : bande de murs (extérieur − intérieur dégagé), avec passage de
  // porte. La bande EXTÉRIEURE est élargie par le rayon de l'agent comme les
  // meubles : sans ça, les waypoints longent le mur à0,15 et le corps du Sim
  // (0,34) traverse visuellement les murs — « il fonce sur la maison ».
  const innerX1 = HOUSE.x1 + HOUSE.wall + AGENT_RADIUS;
  const innerX2 = HOUSE.x2 - HOUSE.wall - AGENT_RADIUS;
  const innerZ1 = HOUSE.z1 + HOUSE.wall + AGENT_RADIUS;
  const innerZ2 = HOUSE.z2 - HOUSE.wall - AGENT_RADIUS;
  blockRect(
    blocked,
    HOUSE.x1 - AGENT_RADIUS,
    HOUSE.z1 - AGENT_RADIUS,
    HOUSE.x2 + AGENT_RADIUS,
    HOUSE.z2 + AGENT_RADIUS,
  );
  unblockRect(blocked, innerX1, innerZ1, innerX2, innerZ2);
  // Ouverture de porte (traverse la bande avant)
  unblockRect(blocked, HOUSE.doorX1, HOUSE.z2 - HOUSE.wall - AGENT_RADIUS - 0.05, HOUSE.doorX2, HOUSE.z2 + 0.35);

  // Objets solides (emprise élargie par le rayon de l'agent)
  for (const obj of objects) {
    const t = OBJECT_TYPES[obj.typeId];
    const type: ObjectType | null = t && t.solid ? t : null;
    if (!type) continue;
    const hw = type.w / 2 + AGENT_RADIUS;
    const hd = type.d / 2 + AGENT_RADIUS;
    blockRect(blocked, obj.x - hw, obj.z - hd, obj.x + hw, obj.z + hd);
  }

  return new NavGrid(blocked);
}

/** Position marchable la plus proche de (x, z) — recherche par anneaux.
 *  Sert au tap joueur (le point exact peut tomber dans un mur/objet) et aux
 *  points d'usage dont la cellule serait bloquée par une emprise proche. */
export function nearestWalkable(nav: NavGrid, x: number, z: number, maxRadius = 3): Vec2 | null {
  if (nav.isWalkable(x, z)) return { x, z };
  for (let r = CELL; r <= maxRadius + 1e-9; r += CELL) {
    const steps = Math.max(8, Math.round((2 * Math.PI * r) / CELL));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (nav.isWalkable(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

/** A* sur grille. Retourne [] si inaccessible. Les points colinéaires sont fusionnés. */
export function findPath(nav: NavGrid, from: Vec2, to: Vec2): Vec2[] {
  // Destination dans un obstacle : inaccessible. Départ bloqué : on tente quand même
  // (récupération si un objet a été placé sous le Sim).
  if (!nav.isWalkable(to.x, to.z)) return [];
  const si = worldToCell(from.x);
  const sj = worldToCell(from.z);
  const gi = worldToCell(to.x);
  const gj = worldToCell(to.z);
  if (!inGrid(si, sj) || !inGrid(gi, gj)) return [];
  if (nav.blocked[gj * GRID_SIZE + gi]) return [];

  const n = GRID_SIZE * GRID_SIZE;
  const gScore = new Float32Array(n).fill(Infinity);
  const cameFrom = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const start = sj * GRID_SIZE + si;
  const goal = gj * GRID_SIZE + gi;
  gScore[start] = 0;

  const h = (idx: number): number => {
    const i = idx % GRID_SIZE;
    const j = (idx / GRID_SIZE) | 0;
    const dx = Math.abs(i - gi);
    const dz = Math.abs(j - gj);
    return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); // octile
  };

  // File de priorité (tas binaire simple)
  const heap: number[] = [start];
  const heapH: number[] = [h(start)];
  const push = (idx: number): void => {
    heap.push(idx);
    heapH.push(h(idx));
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heapH[p]! <= heapH[c]!) break;
      [heap[p], heap[c]] = [heap[c]!, heap[p]!];
      [heapH[p], heapH[c]] = [heapH[c]!, heapH[p]!];
      c = p;
    }
  };
  const pop = (): number | undefined => {
    const top = heap[0];
    if (top === undefined) return undefined;
    const lastIdx = heap.pop()!;
    const lastH = heapH.pop()!;
    if (heap.length > 0) {
      heap[0] = lastIdx;
      heapH[0] = lastH;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && heapH[l]! < heapH[m]!) m = l;
        if (r < heap.length && heapH[r]! < heapH[m]!) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c]!, heap[m]!];
        [heapH[m], heapH[c]] = [heapH[c]!, heapH[m]!];
        c = m;
      }
    }
    return top;
  };

  const DIRS: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  let found = false;
  let guard = 0;
  while (heap.length > 0 && guard++ < n * 4) {
    const current = pop()!;
    if (current === goal) {
      found = true;
      break;
    }
    if (closed[current]) continue;
    closed[current] = 1;
    const ci = current % GRID_SIZE;
    const cj = (current / GRID_SIZE) | 0;
    for (const [di, dj] of DIRS) {
      const ni = ci + di;
      const nj = cj + dj;
      if (!inGrid(ni, nj)) continue;
      const niIdx = nj * GRID_SIZE + ni;
      if (closed[niIdx] || nav.blocked[niIdx]) continue;
      // Pas de coupe d'angle : les deux cellules adjacentes doivent être libres
      if (di !== 0 && dj !== 0) {
        if (nav.blocked[cj * GRID_SIZE + ni] || nav.blocked[nj * GRID_SIZE + ci]) continue;
      }
      const stepCost = di !== 0 && dj !== 0 ? 1.4142 : 1;
      const tentative = gScore[current]! + stepCost;
      if (tentative < gScore[niIdx]!) {
        gScore[niIdx] = tentative;
        cameFrom[niIdx] = current;
        push(niIdx);
      }
    }
  }
  if (!found) return [];

  // Reconstruction
  const cells: number[] = [];
  let cur = goal;
  while (cur !== -1) {
    cells.push(cur);
    if (cur === start) break;
    cur = cameFrom[cur]!;
  }
  cells.reverse();

  // Positions monde + fusion des points colinéaires
  const raw: Vec2[] = cells.map((idx) => ({
    x: cellCenter(idx % GRID_SIZE),
    z: cellCenter((idx / GRID_SIZE) | 0),
  }));
  raw[raw.length - 1] = { x: to.x, z: to.z }; // fin exacte
  const out: Vec2[] = [];
  for (let k = 0; k < raw.length; k++) {
    const p = raw[k]!;
    if (k > 0 && k < raw.length - 1) {
      const prev = raw[k - 1]!;
      const next = raw[k + 1]!;
      const collinear =
        (Math.sign(p.x - prev.x) === Math.sign(next.x - p.x) &&
          Math.sign(p.z - prev.z) === Math.sign(next.z - p.z) &&
          Math.abs(p.x - prev.x) + Math.abs(p.z - prev.z) > 0 &&
          Math.abs(p.x - prev.x) * Math.abs(next.z - p.z) ===
            Math.abs(p.z - prev.z) * Math.abs(next.x - p.x));
      if (collinear) continue;
    }
    out.push(p);
  }
  return out;
}
