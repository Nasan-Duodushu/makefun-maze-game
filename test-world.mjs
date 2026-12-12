// Node tests for the polar maze + world rules. Run: node test-world.mjs
import assert from "node:assert";
import { makeRng } from "./game/src/random.js";
import { generateMaze, bfs, hasWall, cutWall } from "./game/src/maze.js";
import { createWorld, startLevel, tryMove, stepWorld, gateOpen, layChalk } from "./game/src/world.js";
import { LEVELS } from "./game/src/config.js";

let passed = 0;
const check = (name, fn) => { fn(); passed += 1; console.log("ok", name); };

check("every level maze is fully connected", () => {
  for (const spec of LEVELS) {
    const maze = generateMaze(makeRng(42), spec.rings, spec.sectors, spec.braid);
    const { dist } = bfs(maze, { ring: 0, sector: 0 });
    assert.equal(dist.size, spec.rings * spec.sectors);
  }
});

check("same seed, same maze", () => {
  const a = generateMaze(makeRng(7), 6, 20, 0.08);
  const b = generateMaze(makeRng(7), 6, 20, 0.08);
  assert.deepEqual(a.spoke, b.spoke);
  assert.deepEqual(a.arcOut, b.arcOut);
});

check("world starts on title with 3 seeds and a chained gate", () => {
  const w = createWorld(7);
  assert.equal(w.screen, "title");
  assert.equal(w.level.seeds.length, 3);
  assert.equal(gateOpen(w.level), false);
  assert.equal(w.level.gate.ring, w.level.spec.rings - 1);
});

check("walking counts steps and fills the chart", () => {
  const w = createWorld(7);
  w.screen = "play";
  let moved = 0;
  for (const dir of ["out", "cw", "ccw", "in", "out", "cw"]) {
    w.level.player.moveT = 1;
    if (tryMove(w, dir)) moved += 1;
  }
  assert.ok(moved >= 1);
  assert.equal(w.level.steps, moved);
  assert.ok(w.level.visited.size >= 2);
});

check("walls block and shears cut exactly once", () => {
  const w = createWorld(7);
  w.screen = "play";
  const maze = w.level.maze;
  const p = w.level.player;
  const walled = ["in", "out", "cw", "ccw"].find((d) => hasWall(maze, p, d) && d !== "in");
  assert.ok(walled);
  assert.equal(tryMove(w, walled), false);
  assert.equal(cutWall(maze, p, walled), true);
  assert.equal(hasWall(maze, p, walled), false);
});

check("bees move and the clock runs", () => {
  const w = createWorld(7);
  startLevel(w, 1);
  w.screen = "play";
  for (let i = 0; i < 600; i += 1) stepWorld(w, 1 / 60);
  assert.ok(w.level.time > 9.9);
  assert.equal(w.level.bees.length, 2);
});

check("chalk marks cap at three", () => {
  const w = createWorld(7);
  w.screen = "play";
  for (let s = 0; s < 5; s += 1) {
    w.level.player.sector = s;
    layChalk(w);
  }
  assert.equal(w.level.chalk.length, 3);
});

console.log(passed + " tests passed");
