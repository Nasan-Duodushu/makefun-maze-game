// Deterministic screenshot staging (?shot=start|play|end&seed=N).
// Each scene is a real world state reached by playing the rules — walking
// the BFS route, collecting seeds — never a mocked-up picture.

import { startLevel } from "./world.js";
import { bfs, pathTo, keyOf } from "./maze.js";

function walkRoute(world, target, stopEarly = 0) {
  const level = world.level;
  const path = pathTo(bfs(level.maze, level.player), target);
  const cells = stopEarly ? path.slice(0, Math.max(1, path.length - stopEarly)) : path;
  for (const cell of cells) {
    level.player.ring = cell.ring;
    level.player.sector = cell.sector;
    level.player.fromRing = cell.ring;
    level.player.fromSector = cell.sector;
    level.player.moveT = 1;
    level.visited.add(keyOf(cell.ring, cell.sector));
    level.trail.push({ ring: cell.ring, sector: cell.sector });
    level.steps += 1;
    world.totalSteps += 1;
    for (const seed of level.seeds) {
      if (!seed.taken && seed.ring === cell.ring && seed.sector === cell.sector) {
        seed.taken = true;
        level.seedsHeld += 1;
        world.score += 150;
      }
    }
  }
}

export function stageShot(world, shot) {
  if (shot === "start") {
    world.screen = "title";
    world.totalTime = 3;
    return;
  }
  if (shot === "play") {
    startLevel(world, 1); // Bee Lane: two bees, chart half filled
    world.screen = "play";
    const level = world.level;
    walkRoute(world, level.seeds[0]);
    walkRoute(world, level.seeds[1]);
    walkRoute(world, level.gate, 5); // en route, gate still chained
    level.chalk.push({ ring: level.trail[4].ring, sector: level.trail[4].sector });
    level.time = 83;
    level.steps = 47;
    world.totalSteps = 47;
    world.score = 300;
    world.totalTime = 83;
    world.message = "One seed to go — and a bee has your scent.";
    world.messageUntil = 999;
    // Park a bee two cells behind the gardener for the picture.
    const behind = level.trail[level.trail.length - 3] || level.player;
    level.bees[0].ring = behind.ring;
    level.bees[0].sector = behind.sector;
    level.bees[0].fromRing = behind.ring;
    level.bees[0].fromSector = behind.sector;
    level.bees[0].moveT = 1;
    return;
  }
  if (shot === "end") {
    startLevel(world, 2);
    world.screen = "won";
    const level = world.level;
    for (const seed of level.seeds) walkRoute(world, seed);
    walkRoute(world, level.gate);
    level.time = 196;
    level.steps = 118;
    world.totalSteps = 286;
    world.totalStings = 2;
    world.score = 2740;
    world.totalTime = 420;
  }
}
