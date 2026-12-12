// Canvas painting: the orchard, the filling chart, HUD and screens.
// Everything is drawn from world state each frame; decoration speckles use
// a per-cell hash so the picture is stable between frames and screenshots.

import { VIEW, ORCHARD, CHART, PALETTE as C, STRINGS, RULES, LEVELS } from "./config.js";
import { cellHash } from "./random.js";
import { keyOf } from "./maze.js";
import { gateOpen, formatTime } from "./world.js";

const TAU = Math.PI * 2;

export function cellGeometry(spec, ring, sector) {
  const ringW = (ORCHARD.radius - ORCHARD.plaza) / spec.rings;
  const rIn = ORCHARD.plaza + ring * ringW;
  const rOut = rIn + ringW;
  const step = TAU / spec.sectors;
  const a0 = sector * step - Math.PI / 2;
  return { rIn, rOut, rMid: (rIn + rOut) / 2, a0, a1: a0 + step, aMid: a0 + step / 2, ringW, step };
}

export function cellPoint(spec, ring, sector, cx = ORCHARD.cx, cy = ORCHARD.cy, scale = 1) {
  const g = cellGeometry(spec, ring, sector);
  return {
    x: cx + Math.cos(g.aMid) * g.rMid * scale,
    y: cy + Math.sin(g.aMid) * g.rMid * scale,
    angle: g.aMid,
  };
}

function wedge(ctx, cx, cy, rIn, rOut, a0, a1) {
  ctx.beginPath();
  ctx.arc(cx, cy, rOut, a0, a1);
  ctx.arc(cx, cy, rIn, a1, a0, true);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function draw(ctx, world) {
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawPaperGrain(ctx);
  drawOrchard(ctx, world);
  drawPanel(ctx, world);
  if (world.screen === "title") drawTitle(ctx, world);
  if (world.screen === "levelDone") drawLevelDone(ctx, world);
  if (world.screen === "won") drawWon(ctx, world);
  if (world.paused && world.screen === "play") drawPaused(ctx);
}

function drawPaperGrain(ctx) {
  ctx.fillStyle = "rgba(160,120,50,0.05)";
  for (let i = 0; i < 240; i += 1) {
    const x = cellHash(i, 3, 9) * VIEW.width;
    const y = cellHash(i, 7, 4) * VIEW.height;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawOrchard(ctx, world) {
  const level = world.level;
  const spec = level.spec;
  const { cx, cy, radius } = ORCHARD;
  // Sun rays turning slowly behind the hedges.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(world.totalTime * 0.02);
  ctx.fillStyle = "rgba(245,166,35,0.10)";
  for (let i = 0; i < 12; i += 1) {
    ctx.rotate(TAU / 12);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius + 34, -0.07, 0.07);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Orchard ground + fence.
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 16, 0, TAU);
  ctx.fillStyle = "#e9f0c9";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#9a6b35";
  ctx.stroke();
  ctx.setLineDash([3, 14]);
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#b5854a";
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 16, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  // Path cells: pale until walked, warm gold once the chart knows them.
  for (let r = 0; r < spec.rings; r += 1) {
    for (let s = 0; s < spec.sectors; s += 1) {
      const g = cellGeometry(spec, r, s);
      wedge(ctx, cx, cy, g.rIn + 2, g.rOut - 2, g.a0 + 0.012, g.a1 - 0.012);
      ctx.fillStyle = level.visited.has(keyOf(r, s)) ? C.pathWalked : C.path;
      ctx.fill();
      if (cellHash(r, s, 1) > 0.72) {
        const p = cellPoint(spec, r, s);
        drawFlower(ctx, p.x + (cellHash(r, s, 2) - 0.5) * 18, p.y + (cellHash(r, s, 3) - 0.5) * 18,
          cellHash(r, s, 5) > 0.5 ? "#e58bb1" : "#ffffff");
      }
    }
  }
  // Walked trail: petal dots along the gardener's route.
  ctx.fillStyle = "rgba(228,87,46,0.55)";
  for (const cell of level.trail) {
    const p = cellPoint(spec, cell.ring, cell.sector);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, TAU);
    ctx.fill();
  }
  drawHedges(ctx, world);
  drawPlaza(ctx, world);
  drawGate(ctx, world);
  for (const chalk of level.chalk) drawChalk(ctx, spec, chalk);
  for (const seed of level.seeds) if (!seed.taken) drawSeed(ctx, world, seed);
  for (const bee of level.bees) drawBee(ctx, world, bee);
  drawGardener(ctx, world);
  if (world.totalTime < level.compassUntil) drawCompass(ctx, world);
  if (world.totalTime < level.stingFlashUntil) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 16, 0, TAU);
    ctx.fillStyle = "rgba(228,87,46,0.16)";
    ctx.fill();
  }
}

function drawHedges(ctx, world) {
  const level = world.level;
  const spec = level.spec;
  const maze = level.maze;
  const { cx, cy } = ORCHARD;
  ctx.lineCap = "round";
  for (let r = 0; r < spec.rings; r += 1) {
    for (let s = 0; s < spec.sectors; s += 1) {
      const g = cellGeometry(spec, r, s);
      if (maze.spoke[r][s]) {
        // Radial hedge on the clockwise edge.
        const x0 = cx + Math.cos(g.a1) * (g.rIn - 2);
        const y0 = cy + Math.sin(g.a1) * (g.rIn - 2);
        const x1 = cx + Math.cos(g.a1) * (g.rOut + 2);
        const y1 = cy + Math.sin(g.a1) * (g.rOut + 2);
        hedgeStroke(ctx, x0, y0, x1, y1, r, s);
      }
      if (r < spec.rings - 1 && maze.arcOut[r][s]) {
        ctx.beginPath();
        ctx.arc(cx, cy, g.rOut, g.a0 - 0.01, g.a1 + 0.01);
        ctx.lineWidth = 13;
        ctx.strokeStyle = C.hedgeDark;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, g.rOut, g.a0, g.a1);
        ctx.lineWidth = 9;
        ctx.strokeStyle = C.hedge;
        ctx.stroke();
        leafSpeckle(ctx, cx, cy, g.rOut, g.aMid, r, s);
      }
    }
  }
  // Outer hedge ring, with the gate gap left open.
  const gateG = cellGeometry(spec, level.gate.ring, level.gate.sector);
  ctx.beginPath();
  ctx.arc(cx, cy, ORCHARD.radius, gateG.a1 + 0.02, gateG.a0 + TAU - 0.02);
  ctx.lineWidth = 15;
  ctx.strokeStyle = C.hedgeDark;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, ORCHARD.radius, gateG.a1 + 0.02, gateG.a0 + TAU - 0.02);
  ctx.lineWidth = 10;
  ctx.strokeStyle = C.hedge;
  ctx.stroke();
}

function hedgeStroke(ctx, x0, y0, x1, y1, r, s) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineWidth = 13;
  ctx.strokeStyle = C.hedgeDark;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineWidth = 9;
  ctx.strokeStyle = C.hedge;
  ctx.stroke();
  ctx.fillStyle = C.hedgeLight;
  for (let i = 0; i < 3; i += 1) {
    const t = 0.2 + 0.3 * i + cellHash(r, s, i) * 0.12;
    ctx.beginPath();
    ctx.arc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 2.6, 0, TAU);
    ctx.fill();
  }
}

function leafSpeckle(ctx, cx, cy, radius, angle, r, s) {
  ctx.fillStyle = C.hedgeLight;
  for (let i = -1; i <= 1; i += 1) {
    const a = angle + i * 0.05 + (cellHash(r, s, i + 4) - 0.5) * 0.04;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 2.6, 0, TAU);
    ctx.fill();
  }
}

function drawFlower(ctx, x, y, colour) {
  ctx.fillStyle = colour;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.6, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = C.sun;
  ctx.beginPath();
  ctx.arc(x, y, 2.2, 0, TAU);
  ctx.fill();
}

function drawPlaza(ctx, world) {
  const { cx, cy, plaza } = ORCHARD;
  ctx.beginPath();
  ctx.arc(cx, cy, plaza, 0, TAU);
  ctx.fillStyle = "#fdf6dd";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = C.panelEdge;
  ctx.stroke();
  drawSunEmblem(ctx, cx, cy, 24, world.totalTime * 0.15);
}

function drawSunEmblem(ctx, x, y, radius, spin = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = C.sun;
  for (let i = 0; i < 8; i += 1) {
    ctx.rotate(TAU / 8);
    ctx.beginPath();
    ctx.moveTo(radius * 0.75, -radius * 0.16);
    ctx.lineTo(radius * 1.35, 0);
    ctx.lineTo(radius * 0.75, radius * 0.16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, TAU);
  ctx.fillStyle = C.sunCore;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.sun;
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, world) {
  const level = world.level;
  const spec = level.spec;
  const g = cellGeometry(spec, level.gate.ring, level.gate.sector);
  const open = gateOpen(level);
  const gx = ORCHARD.cx + Math.cos(g.aMid) * (ORCHARD.radius + 6);
  const gy = ORCHARD.cy + Math.sin(g.aMid) * (ORCHARD.radius + 6);
  // Glowing exit cell + arch posts + chain or open doors.
  wedge(ctx, ORCHARD.cx, ORCHARD.cy, g.rIn + 2, g.rOut - 2, g.a0 + 0.02, g.a1 - 0.02);
  ctx.fillStyle = open ? "rgba(245,166,35,0.55)" : "rgba(228,87,46,0.28)";
  ctx.fill();
  for (const a of [g.a0, g.a1]) {
    const px = ORCHARD.cx + Math.cos(a) * (ORCHARD.radius + 8);
    const py = ORCHARD.cy + Math.sin(a) * (ORCHARD.radius + 8);
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, TAU);
    ctx.fillStyle = "#9a6b35";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#6e4a20";
    ctx.stroke();
  }
  drawSunEmblem(ctx, gx, gy, 17, world.totalTime * 0.4);
  ctx.font = "bold 19px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = C.ink;
  const labelR = ORCHARD.radius + 40;
  const labelX = Math.max(86, Math.min(736, ORCHARD.cx + Math.cos(g.aMid) * labelR));
  const labelY = Math.max(24, Math.min(786, ORCHARD.cy + Math.sin(g.aMid) * labelR + 6));
  ctx.fillText(open ? "SUN-GATE · OPEN" : "SUN-GATE", labelX, labelY);
  if (!open) {
    // Chain across the gap, one link per missing seed.
    ctx.strokeStyle = "#5b4a2f";
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(ORCHARD.cx, ORCHARD.cy, ORCHARD.radius + 6, g.a0, g.a1);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawChalk(ctx, spec, chalk) {
  const p = cellPoint(spec, chalk.ring, chalk.sector);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p.x - 8, p.y - 8); ctx.lineTo(p.x + 8, p.y + 8);
  ctx.moveTo(p.x + 8, p.y - 8); ctx.lineTo(p.x - 8, p.y + 8);
  ctx.stroke();
  ctx.strokeStyle = "rgba(61,44,20,0.5)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawSeed(ctx, world, seed) {
  const p = cellPoint(world.level.spec, seed.ring, seed.sector);
  const pulse = 1 + Math.sin(world.totalTime * 4 + seed.ring) * 0.12;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 17 * pulse, 0, TAU);
  ctx.fillStyle = "rgba(245,166,35,0.30)";
  ctx.fill();
  drawSunEmblem(ctx, p.x, p.y, 11 * pulse, world.totalTime * 0.8);
}

function interpolatedPoint(spec, mover) {
  const S = spec.sectors;
  let sector = mover.sector;
  let from = mover.fromSector;
  if (sector - from > S / 2) from += S;
  if (from - sector > S / 2) sector += S;
  const t = mover.moveT;
  const ring = mover.fromRing + (mover.ring - mover.fromRing) * t;
  const sec = from + (sector - from) * t;
  const ringW = (ORCHARD.radius - ORCHARD.plaza) / spec.rings;
  const rMid = ORCHARD.plaza + (ring + 0.5) * ringW;
  const angle = ((sec + 0.5) / S) * TAU - Math.PI / 2;
  return {
    x: ORCHARD.cx + Math.cos(angle) * rMid,
    y: ORCHARD.cy + Math.sin(angle) * rMid,
    angle,
  };
}

function drawBee(ctx, world, bee) {
  const p = interpolatedPoint(world.level.spec, bee);
  const bob = Math.sin(world.totalTime * 9 + bee.ring * 2) * 2.5;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(p.angle + Math.PI / 2);
  // Wings.
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 10, -4, 9, 5, side * 0.6, 0, TAU);
    ctx.fill();
  }
  // Striped body.
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 14, 0, 0, TAU);
  ctx.fillStyle = C.bee;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = "#3d2c14";
  ctx.fillRect(-11, -4, 22, 5);
  ctx.fillRect(-11, 5, 22, 5);
  ctx.restore();
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.beginPath();
  ctx.arc(0, -11, 5.5, 0, TAU);
  ctx.fillStyle = "#3d2c14";
  ctx.fill();
  ctx.restore();
}

function drawGardener(ctx, world) {
  const level = world.level;
  const p = interpolatedPoint(level.spec, level.player);
  const bump = level.bumpT > 0 ? Math.sin(level.bumpT * 40) * 2 : 0;
  ctx.save();
  ctx.translate(p.x + bump, p.y);
  // Shadow + body (teal coat) + straw hat: readable at a glance.
  ctx.beginPath();
  ctx.ellipse(0, 13, 13, 5, 0, 0, TAU);
  ctx.fillStyle = "rgba(61,44,20,0.25)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 2, 16, 0, TAU);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 2, 14, 0, TAU);
  ctx.fillStyle = "#1f7a72";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#14544e";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -4, 16, 0, TAU);
  ctx.fillStyle = "#f2d38a";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#c79a3d";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -4, 8, 0, TAU);
  ctx.fillStyle = "#e8b95c";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -4, 8, 0, TAU);
  ctx.strokeStyle = C.coral;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawCompass(ctx, world) {
  const level = world.level;
  const from = interpolatedPoint(level.spec, level.player);
  const gate = cellPoint(level.spec, level.gate.ring, level.gate.sector);
  const angle = Math.atan2(gate.y - from.y, gate.x - from.x);
  ctx.save();
  ctx.translate(from.x, from.y - 30);
  ctx.rotate(angle);
  ctx.fillStyle = C.coral;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(6, -8); ctx.lineTo(6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = C.coral;
  ctx.fillText("gate that way", from.x, from.y - 46);
}

// ---- Side panel: title, chart that fills, counters, tools ----

function drawPanel(ctx, world) {
  const level = world.level;
  const x = 838;
  roundRect(ctx, x, 28, 414, 744, 18);
  ctx.fillStyle = C.panel;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.panelEdge;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = C.ink;
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText(STRINGS.title, x + 207, 76);
  ctx.font = "italic 19px Georgia, serif";
  ctx.fillStyle = C.muted;
  ctx.fillText("level " + (world.levelIndex + 1) + "/" + LEVELS.length +
    " — " + level.spec.name, x + 207, 104);
  drawChart(ctx, world);
  // Counters row.
  const stats = [
    ["TIME", formatTime(level.time)],
    ["STEPS", String(level.steps)],
    ["STINGS", String(level.stings)],
    ["SCORE", String(world.score)],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 24 + i * 96;
    roundRect(ctx, sx, 486, 88, 66, 10);
    ctx.fillStyle = "#fdf6dd";
    ctx.fill();
    ctx.strokeStyle = C.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = C.muted;
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText(label, sx + 44, 510);
    ctx.fillStyle = C.ink;
    ctx.font = "bold 27px Georgia, serif";
    ctx.fillText(value, sx + 44, 541);
  });
  // Seeds + tools.
  ctx.textAlign = "left";
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillStyle = C.ink;
  ctx.fillText("Sun-seeds", x + 28, 592);
  for (let i = 0; i < RULES.seedsPerLevel; i += 1) {
    const sx = x + 150 + i * 44;
    if (i < level.seedsHeld) drawSunEmblem(ctx, sx, 584, 14, world.totalTime * 0.5);
    else {
      ctx.beginPath();
      ctx.arc(sx, 584, 13, 0, TAU);
      ctx.strokeStyle = C.panelEdge;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.font = "19px Georgia, serif";
  ctx.fillStyle = C.ink;
  ctx.fillText(`Chalk marks ${level.chalk.length}/${RULES.chalkMarks}   ·   Shears ${level.shears}   ·   Bees ${level.bees.length}`,
    x + 28, 628);
  ctx.fillStyle = gateOpen(level) ? C.hedge : C.coral;
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText(gateOpen(level) ? "Sun-gate: OPEN — run for it!" :
    `Sun-gate: chained (${level.seedsHeld}/${RULES.seedsPerLevel} seeds)`, x + 28, 660);
  // Message / controls.
  ctx.textAlign = "center";
  if (world.message && world.totalTime < world.messageUntil) {
    ctx.font = "italic bold 20px Georgia, serif";
    ctx.fillStyle = C.coral;
    wrapText(ctx, world.message, x + 207, 700, 380, 24);
  } else {
    ctx.font = "16px Georgia, serif";
    ctx.fillStyle = C.muted;
    STRINGS.controls.forEach((line, i) => ctx.fillText(line, x + 207, 692 + i * 21));
  }
}

function drawChart(ctx, world) {
  const level = world.level;
  const spec = level.spec;
  const { cx, cy, radius } = CHART;
  ctx.textAlign = "center";
  ctx.fillStyle = C.ink;
  ctx.font = "bold 19px Georgia, serif";
  ctx.fillText(STRINGS.chartTitle, cx, 140);
  ctx.font = "italic 15px Georgia, serif";
  ctx.fillStyle = C.muted;
  ctx.fillText(STRINGS.chartHint + ` · ${level.visited.size}/${spec.rings * spec.sectors} cells`, cx, 162);
  const scale = radius / ORCHARD.radius;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 8, 0, TAU);
  ctx.fillStyle = "#eef3d2";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.panelEdge;
  ctx.stroke();
  const chartCy = cy;
  for (let r = 0; r < spec.rings; r += 1) {
    for (let s = 0; s < spec.sectors; s += 1) {
      if (!level.visited.has(keyOf(r, s))) continue;
      const g = cellGeometry(spec, r, s);
      wedge(ctx, cx, chartCy, (g.rIn + 2) * scale, (g.rOut - 2) * scale, g.a0 + 0.02, g.a1 - 0.02);
      ctx.fillStyle = C.pathWalked;
      ctx.fill();
      ctx.strokeStyle = C.hedge;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  // Gate + seeds + gardener on the chart (seeds only once charted nearby).
  const gateP = cellPoint(spec, level.gate.ring, level.gate.sector, cx, chartCy, scale);
  drawSunEmblem(ctx, gateP.x, gateP.y, 9, 0);
  for (const seed of level.seeds) {
    if (seed.taken || !level.visited.has(keyOf(seed.ring, seed.sector))) continue;
    const p = cellPoint(spec, seed.ring, seed.sector, cx, chartCy, scale);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, TAU);
    ctx.fillStyle = C.sun;
    ctx.fill();
  }
  const me = cellPoint(spec, level.player.ring, level.player.sector, cx, chartCy, scale);
  ctx.beginPath();
  ctx.arc(me.x, me.y, 7, 0, TAU);
  ctx.fillStyle = "#1f7a72";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
}

function banner(ctx, title, lines, hint) {
  roundRect(ctx, 128, 268, 560, 264, 22);
  ctx.fillStyle = "rgba(255,248,230,0.96)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = C.sun;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = C.ink;
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText(title, 408, 340);
  ctx.font = "21px Georgia, serif";
  lines.forEach((line, i) => ctx.fillText(line, 408, 388 + i * 30));
  ctx.font = "bold italic 20px Georgia, serif";
  ctx.fillStyle = C.coral;
  ctx.fillText(hint, 408, 502);
}

function drawTitle(ctx, world) {
  banner(ctx, STRINGS.title, [
    STRINGS.goal,
    "Bees sting you back to your chalk mark.",
    "Cut one hedge with shears. Ping the compass.",
  ], STRINGS.startHint);
  drawSunEmblem(ctx, 408, 292, 20, world.totalTime * 0.5);
}

function drawLevelDone(ctx, world) {
  const level = world.level;
  banner(ctx, "Gate reached!", [
    `${level.spec.name} cleared in ${formatTime(level.time)} · ${level.steps} steps`,
    `Score ${world.score} · stings ${world.totalStings}`,
    `Next: ${LEVELS[world.levelIndex + 1].name} — more rings, more bees.`,
  ], "Press Enter for the next level");
}

function drawWon(ctx, world) {
  banner(ctx, "Orchard champion!", [
    `All ${LEVELS.length} mazes cleared · score ${world.score}`,
    `Total steps ${world.totalSteps} · stings ${world.totalStings}`,
    "The sun-seeds are planted. Summer is saved.",
  ], "Press Enter to play a fresh orchard");
}

function drawPaused(ctx) {
  banner(ctx, "Paused", ["The bees hold their breath."], "Press P to resume");
}
