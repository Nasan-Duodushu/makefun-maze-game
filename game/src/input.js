// Keyboard + mouse. Arrow keys walk in screen direction: of the four maze
// directions, pick the open (or any) neighbour whose on-screen step best
// matches the arrow, so "up" always feels like up even on a round maze.

import { ORCHARD } from "./config.js";
import { cellPoint } from "./render.js";
import { tryMove, layChalk, useShears, pingCompass, advance, restartLevel } from "./world.js";

const DIRS = ["in", "out", "cw", "ccw"];

function neighbourCell(level, dir) {
  const p = level.player;
  const S = level.spec.sectors;
  if (dir === "out") return { ring: Math.min(level.spec.rings - 1, p.ring + 1), sector: p.sector };
  if (dir === "in") return { ring: Math.max(0, p.ring - 1), sector: p.sector };
  if (dir === "cw") return { ring: p.ring, sector: (p.sector + 1) % S };
  return { ring: p.ring, sector: (p.sector + S - 1) % S };
}

export function bestDirection(world, dx, dy) {
  const level = world.level;
  const here = cellPoint(level.spec, level.player.ring, level.player.sector);
  let best = null;
  let bestScore = -Infinity;
  for (const dir of DIRS) {
    const n = neighbourCell(level, dir);
    if (n.ring === level.player.ring && n.sector === level.player.sector) continue;
    const p = cellPoint(level.spec, n.ring, n.sector);
    let vx = p.x - here.x;
    let vy = p.y - here.y;
    const len = Math.hypot(vx, vy) || 1;
    vx /= len; vy /= len;
    const score = vx * dx + vy * dy;
    if (score > bestScore) { bestScore = score; best = dir; }
  }
  return best;
}

export function attachInput(canvas, world, onFirstGesture) {
  const walk = (dx, dy) => {
    const dir = bestDirection(world, dx, dy);
    if (dir) tryMove(world, dir);
  };
  window.addEventListener("keydown", (event) => {
    const k = event.key.toLowerCase();
    onFirstGesture();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) event.preventDefault();
    if (world.screen !== "play") {
      if (k === "enter" || k === " ") advance(world);
      return;
    }
    if (k === "arrowup" || k === "w") walk(0, -1);
    else if (k === "arrowdown" || k === "s") walk(0, 1);
    else if (k === "arrowleft" || k === "a") walk(-1, 0);
    else if (k === "arrowright" || k === "d") walk(1, 0);
    else if (k === " ") layChalk(world);
    else if (k === "x") useShears(world);
    else if (k === "c") pingCompass(world);
    else if (k === "r") restartLevel(world);
    else if (k === "p") world.paused = !world.paused;
    else if (k === "m") world.muted = !world.muted;
  });
  canvas.addEventListener("pointerdown", (event) => {
    onFirstGesture();
    if (world.screen !== "play") { advance(world); return; }
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const dx = x - ORCHARD.cx;
    const dy = y - ORCHARD.cy;
    if (Math.hypot(dx, dy) > ORCHARD.radius + 30) return;
    // Step toward the click: same screen-direction rule as the arrows,
    // measured from the gardener rather than the centre.
    const here = cellPoint(world.level.spec, world.level.player.ring, world.level.player.sector);
    const vx = x - here.x;
    const vy = y - here.y;
    const len = Math.hypot(vx, vy);
    if (len < 12) { layChalk(world); return; }
    walk(vx / len, vy / len);
  });
}
