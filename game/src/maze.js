// Polar hedge maze: concentric rings cut into sectors.
// A cell is { ring, sector }; ring 0 hugs the central plaza, the last ring
// touches the orchard fence. Walls live on the four edges of each cell:
//   arcOut  — the hedge between this ring and the next one out
//   spoke   — the hedge between this sector and the next one clockwise
// Generation is a randomised depth-first spanning tree, then a few extra
// hedges are pruned away ("braiding") so the maze has loops to escape bees.

import { shuffle } from "./random.js";

export const keyOf = (ring, sector) => ring + ":" + sector;

export function generateMaze(rng, rings, sectors, braid) {
  const arcOut = [];   // arcOut[ring][sector]: wall to ring+1
  const spoke = [];    // spoke[ring][sector]: wall to sector+1 (clockwise)
  for (let r = 0; r < rings; r += 1) {
    arcOut.push(new Array(sectors).fill(true));
    spoke.push(new Array(sectors).fill(true));
  }
  const seen = new Set([keyOf(0, 0)]);
  const stack = [{ ring: 0, sector: 0 }];
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const n of rawNeighbours(cell, rings, sectors)) {
      if (!seen.has(keyOf(n.ring, n.sector))) options.push(n);
    }
    if (!options.length) { stack.pop(); continue; }
    const next = options[Math.floor(rng() * options.length)];
    knockDown(arcOut, spoke, cell, next, sectors);
    seen.add(keyOf(next.ring, next.sector));
    stack.push(next);
  }
  // Braid: prune a share of the remaining hedges to open escape loops.
  let pruned = 0;
  const wanted = Math.floor(rings * sectors * braid);
  const candidates = [];
  for (let r = 0; r < rings; r += 1) {
    for (let s = 0; s < sectors; s += 1) {
      if (spoke[r][s]) candidates.push(["spoke", r, s]);
      if (r < rings - 1 && arcOut[r][s]) candidates.push(["arc", r, s]);
    }
  }
  for (const [kind, r, s] of shuffle(rng, candidates)) {
    if (pruned >= wanted) break;
    if (kind === "spoke") spoke[r][s] = false; else arcOut[r][s] = false;
    pruned += 1;
  }
  return { rings, sectors, arcOut, spoke };
}

function rawNeighbours(cell, rings, sectors) {
  const { ring, sector } = cell;
  const out = [
    { ring, sector: (sector + 1) % sectors, dir: "cw" },
    { ring, sector: (sector + sectors - 1) % sectors, dir: "ccw" },
  ];
  if (ring > 0) out.push({ ring: ring - 1, sector, dir: "in" });
  if (ring < rings - 1) out.push({ ring: ring + 1, sector, dir: "out" });
  return out;
}

function knockDown(arcOut, spoke, a, b, sectors) {
  if (a.ring === b.ring) {
    // Clockwise neighbour shares a's spoke; counter-clockwise shares b's.
    if (b.sector === (a.sector + 1) % sectors) spoke[a.ring][a.sector] = false;
    else spoke[b.ring][b.sector] = false;
  } else if (b.ring === a.ring + 1) {
    arcOut[a.ring][a.sector] = false;
  } else {
    arcOut[b.ring][b.sector] = false;
  }
}

// Is there a hedge between cell and the neighbour in direction dir?
export function hasWall(maze, cell, dir) {
  const { ring, sector } = cell;
  const S = maze.sectors;
  if (dir === "cw") return maze.spoke[ring][sector];
  if (dir === "ccw") return maze.spoke[ring][(sector + S - 1) % S];
  if (dir === "out") return ring >= maze.rings - 1 ? true : maze.arcOut[ring][sector];
  if (dir === "in") return ring <= 0 ? true : maze.arcOut[ring - 1][sector];
  return true;
}

// Cut the hedge in direction dir (shears). Returns true if one was there.
export function cutWall(maze, cell, dir) {
  if (!hasWall(maze, cell, dir)) return false;
  const { ring, sector } = cell;
  const S = maze.sectors;
  if (dir === "cw") maze.spoke[ring][sector] = false;
  else if (dir === "ccw") maze.spoke[ring][(sector + S - 1) % S] = false;
  else if (dir === "out" && ring < maze.rings - 1) maze.arcOut[ring][sector] = false;
  else if (dir === "in" && ring > 0) maze.arcOut[ring - 1][sector] = false;
  else return false;
  return true;
}

export function openNeighbours(maze, cell) {
  return rawNeighbours(cell, maze.rings, maze.sectors)
    .filter((n) => !hasWall(maze, cell, n.dir));
}

// Breadth-first distances (and parent links) from a start cell.
export function bfs(maze, start) {
  const dist = new Map([[keyOf(start.ring, start.sector), 0]]);
  const parent = new Map();
  const queue = [start];
  while (queue.length) {
    const cell = queue.shift();
    const d = dist.get(keyOf(cell.ring, cell.sector));
    for (const n of openNeighbours(maze, cell)) {
      const k = keyOf(n.ring, n.sector);
      if (!dist.has(k)) {
        dist.set(k, d + 1);
        parent.set(k, cell);
        queue.push(n);
      }
    }
  }
  return { dist, parent };
}

export function pathTo(bfsResult, target) {
  const path = [];
  let cell = target;
  while (cell) {
    path.push(cell);
    cell = bfsResult.parent.get(keyOf(cell.ring, cell.sector));
  }
  return path.reverse();
}

// The farthest reachable cell from start — where the sun-gate belongs.
export function farthestCell(maze, start) {
  const { dist } = bfs(maze, start);
  let best = start;
  let bestD = -1;
  for (const [k, d] of dist) {
    if (d > bestD) {
      const [ring, sector] = k.split(":").map(Number);
      best = { ring, sector };
      bestD = d;
    }
  }
  return { cell: best, distance: bestD };
}
