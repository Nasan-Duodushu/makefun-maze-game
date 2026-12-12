// Boot + fixed-step loop. ?seed=N fixes the orchard; ?shot=start|play|end
// stages a deterministic scene for screenshots and sets __shotReady.

import { createWorld, stepWorld } from "./world.js";
import { draw } from "./render.js";
import { attachInput } from "./input.js";
import { createAudio } from "./audio.js";
import { stageShot } from "./shots.js";

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 7);
const shot = params.get("shot");

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const world = createWorld(seed);
const audio = createAudio();
if (shot) stageShot(world, shot);

attachInput(canvas, world, () => audio.unlock());

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function frame(now) {
  accumulator += Math.min(0.25, (now - last) / 1000);
  last = now;
  while (accumulator >= STEP) {
    if (!shot) stepWorld(world, STEP);
    accumulator -= STEP;
  }
  if (world.events.length) {
    audio.play(world.events, world.muted);
    world.events.length = 0;
  }
  draw(ctx, world);
  if (shot && !window.__shotReady) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
