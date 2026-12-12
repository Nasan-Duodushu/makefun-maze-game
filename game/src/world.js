// Game state and the pure step function: movement, bees, tools, scoring.
// Rendering and input live elsewhere; everything here is testable in Node.

import { LEVELS, RULES, STRINGS } from "./config.js";
import { makeRng, shuffle } from "./random.js";
import { generateMaze, hasWall, cutWall, bfs, pathTo, farthestCell, keyOf } from "./maze.js";

export function createWorld(seed = 1) {
  const world = {
    seed,
    screen: "title",           // title | play | levelDone | won
    levelIndex: 0,
    totalTime: 0,
    totalSteps: 0,
    totalStings: 0,
    score: 0,
    message: "",
    messageUntil: 0,
    paused: false,
    muted: false,
    events: [],                // sound cues for audio.js: {kind}
    level: null,
  };
  startLevel(world, 0);
  return world;
}

export function startLevel(world, levelIndex) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(world.seed * 1000 + levelIndex * 77 + 13);
  const maze = generateMaze(rng, spec.rings, spec.sectors, spec.braid);
  const start = { ring: 0, sector: 0 };
  // The gate sits on the outer ring, as far from the plaza as the maze allows.
  const outer = [];
  const { dist } = bfs(maze, start);
  for (let s = 0; s < spec.sectors; s += 1) {
    outer.push({ sector: s, d: dist.get(keyOf(spec.rings - 1, s)) ?? 0 });
  }
  outer.sort((a, b) => b.d - a.d);
  const gate = { ring: spec.rings - 1, sector: outer[0].sector };
  // Sun-seeds hide in far corners, spread apart from each other.
  const farCells = [];
  for (let r = 0; r < spec.rings; r += 1) {
    for (let s = 0; s < spec.sectors; s += 1) {
      const d = dist.get(keyOf(r, s)) ?? 0;
      if (d >= 6 && !(r === gate.ring && s === gate.sector)) farCells.push({ ring: r, sector: s, d });
    }
  }
  farCells.sort((a, b) => b.d - a.d);
  const seeds = [];
  for (const cell of shuffle(rng, farCells.slice(0, 40))) {
    if (seeds.length >= RULES.seedsPerLevel) break;
    if (seeds.every((c) => Math.abs(c.ring - cell.ring) + ringGap(c.sector, cell.sector, spec.sectors) >= 4)) {
      seeds.push({ ring: cell.ring, sector: cell.sector, taken: false });
    }
  }
  while (seeds.length < RULES.seedsPerLevel && farCells.length) {
    const cell = farCells.pop();
    seeds.push({ ring: cell.ring, sector: cell.sector, taken: false });
  }
  const bees = [];
  for (let i = 0; i < spec.bees; i += 1) {
    const home = farCells[Math.floor(farCells.length * (0.3 + 0.2 * i))] || gate;
    bees.push({
      ring: home.ring, sector: home.sector,
      fromRing: home.ring, fromSector: home.sector,
      moveT: 1, timer: spec.beeEvery * (0.5 + i * 0.4), home,
    });
  }
  world.levelIndex = levelIndex;
  world.level = {
    spec, maze, start, gate, seeds, bees,
    player: { ring: 0, sector: 0, fromRing: 0, fromSector: 0, moveT: 1, facing: "out" },
    visited: new Set([keyOf(0, 0)]),
    trail: [{ ring: 0, sector: 0 }],
    chalk: [],
    shears: RULES.shearsPerLevel,
    seedsHeld: 0,
    time: 0,
    steps: 0,
    stings: 0,
    compassUntil: 0,
    compassReadyAt: 0,
    gateAnnounced: false,
    bumpT: 0,
    stingFlashUntil: 0,
  };
  return world.level;
}

function ringGap(a, b, sectors) {
  const d = Math.abs(a - b);
  return Math.min(d, sectors - d);
}

export function gateOpen(level) {
  return level.seedsHeld >= RULES.seedsPerLevel;
}

function say(world, text, seconds = 2.6) {
  world.message = text;
  world.messageUntil = world.totalTime + seconds;
}

function cue(world, kind) {
  world.events.push({ kind });
}

// Try to step in a maze direction ("in" | "out" | "cw" | "ccw").
export function tryMove(world, dir) {
  const level = world.level;
  if (world.screen !== "play" || world.paused) return false;
  const p = level.player;
  p.facing = dir;
  if (p.moveT < 1) return false;
  if (hasWall(level.maze, p, dir)) {
    level.bumpT = 0.18;
    cue(world, "bump");
    return false;
  }
  const S = level.spec.sectors;
  p.fromRing = p.ring;
  p.fromSector = p.sector;
  if (dir === "out") p.ring += 1;
  else if (dir === "in") p.ring -= 1;
  else if (dir === "cw") p.sector = (p.sector + 1) % S;
  else p.sector = (p.sector + S - 1) % S;
  p.moveT = 0;
  level.steps += 1;
  world.totalSteps += 1;
  level.visited.add(keyOf(p.ring, p.sector));
  level.trail.push({ ring: p.ring, sector: p.sector });
  if (level.trail.length > 400) level.trail.shift();
  cue(world, "step");
  collectSeed(world);
  checkGate(world);
  checkSting(world);
  return true;
}

function collectSeed(world) {
  const level = world.level;
  const p = level.player;
  for (const seed of level.seeds) {
    if (!seed.taken && seed.ring === p.ring && seed.sector === p.sector) {
      seed.taken = true;
      level.seedsHeld += 1;
      world.score += RULES.seedScore;
      cue(world, "seed");
      if (gateOpen(level) && !level.gateAnnounced) {
        level.gateAnnounced = true;
        say(world, STRINGS.gateOpen);
        cue(world, "gate");
      } else {
        say(world, `Sun-seed ${level.seedsHeld} of ${RULES.seedsPerLevel}.`, 1.8);
      }
    }
  }
}

function checkGate(world) {
  const level = world.level;
  const p = level.player;
  if (p.ring !== level.gate.ring || p.sector !== level.gate.sector) return;
  if (!gateOpen(level)) {
    say(world, STRINGS.gateLocked);
    cue(world, "locked");
    return;
  }
  const parBonus = Math.max(0, Math.round((RULES.parSecondsPerLevel - level.time) * 2));
  world.score += RULES.levelScore + parBonus;
  cue(world, "levelDone");
  world.screen = world.levelIndex >= LEVELS.length - 1 ? "won" : "levelDone";
}

function checkSting(world) {
  const level = world.level;
  const p = level.player;
  for (const bee of level.bees) {
    if (bee.ring === p.ring && bee.sector === p.sector && bee.moveT >= 1) {
      sting(world);
      return;
    }
  }
}

function sting(world) {
  const level = world.level;
  const p = level.player;
  const back = level.chalk.length ? level.chalk[level.chalk.length - 1] : level.start;
  p.ring = back.ring;
  p.sector = back.sector;
  p.fromRing = back.ring;
  p.fromSector = back.sector;
  p.moveT = 1;
  level.time += RULES.stingPenaltySeconds;
  level.stings += 1;
  world.totalStings += 1;
  level.stingFlashUntil = world.totalTime + 0.5;
  say(world, STRINGS.stung);
  cue(world, "sting");
}

export function layChalk(world) {
  const level = world.level;
  if (world.screen !== "play") return;
  const p = level.player;
  if (level.chalk.some((c) => c.ring === p.ring && c.sector === p.sector)) return;
  level.chalk.push({ ring: p.ring, sector: p.sector });
  if (level.chalk.length > RULES.chalkMarks) level.chalk.shift();
  say(world, "Chalk mark laid. A sting returns you here.", 1.8);
  cue(world, "chalk");
}

export function useShears(world) {
  const level = world.level;
  if (world.screen !== "play") return;
  if (level.shears <= 0) { say(world, STRINGS.noShears); return; }
  if (cutWall(level.maze, level.player, level.player.facing)) {
    level.shears -= 1;
    say(world, STRINGS.cut);
    cue(world, "snip");
  } else {
    say(world, "No hedge that way to cut.", 1.6);
  }
}

export function pingCompass(world) {
  const level = world.level;
  if (world.screen !== "play") return;
  if (world.totalTime < level.compassReadyAt) {
    say(world, "The compass needle is still settling…", 1.4);
    return;
  }
  level.compassUntil = world.totalTime + RULES.compassSeconds;
  level.compassReadyAt = world.totalTime + RULES.compassCooldown;
  cue(world, "ping");
}

export function advance(world) {
  // Enter / click on title, level-done and won screens.
  if (world.screen === "title") {
    world.screen = "play";
    cue(world, "start");
  } else if (world.screen === "levelDone") {
    startLevel(world, world.levelIndex + 1);
    world.screen = "play";
    cue(world, "start");
  } else if (world.screen === "won") {
    const fresh = createWorld(world.seed + 1);
    Object.assign(world, fresh);
    world.screen = "play";
  }
}

export function restartLevel(world) {
  if (world.screen !== "play") return;
  const heldScore = world.score;
  startLevel(world, world.levelIndex);
  world.score = heldScore;
  say(world, "Back to the plaza. The hedges remember nothing.", 2);
}

function stepBee(world, bee, dt) {
  const level = world.level;
  if (bee.moveT < 1) {
    bee.moveT = Math.min(1, bee.moveT + dt / 0.3);
    return;
  }
  bee.timer -= dt;
  if (bee.timer > 0) return;
  bee.timer = level.spec.beeEvery;
  const p = level.player;
  const hunt = bfs(level.maze, bee);
  const toPlayer = hunt.dist.get(keyOf(p.ring, p.sector)) ?? 99;
  let target = null;
  if (toPlayer <= 7 && toPlayer > 0) {
    // Chase along the shortest path, but only while the gardener is near.
    const path = pathTo(bfs(level.maze, p), bee);
    target = path.length > 1 ? path[path.length - 2] : null;
  }
  if (!target) {
    // Otherwise drift homeward / wander the ring.
    const options = [];
    for (const dir of ["cw", "ccw", "in", "out"]) {
      if (!hasWall(level.maze, bee, dir)) options.push(dir);
    }
    if (!options.length) return;
    const dir = options[(bee.ring * 7 + bee.sector * 3 + Math.floor(world.totalTime)) % options.length];
    const S = level.spec.sectors;
    target = { ring: bee.ring, sector: bee.sector };
    if (dir === "out") target.ring += 1;
    else if (dir === "in") target.ring -= 1;
    else if (dir === "cw") target.sector = (target.sector + 1) % S;
    else target.sector = (target.sector + S - 1) % S;
  }
  bee.fromRing = bee.ring;
  bee.fromSector = bee.sector;
  bee.ring = target.ring;
  bee.sector = target.sector;
  bee.moveT = 0;
  if (bee.ring === p.ring && bee.sector === p.sector) sting(world);
}

export function stepWorld(world, dt) {
  if (world.paused) return;
  world.totalTime += dt;
  const level = world.level;
  if (level.bumpT > 0) level.bumpT -= dt;
  if (world.screen !== "play") return;
  level.time += dt;
  const p = level.player;
  if (p.moveT < 1) p.moveT = Math.min(1, p.moveT + dt / RULES.moveSeconds);
  for (const bee of level.bees) stepBee(world, bee, dt);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export { farthestCell };
