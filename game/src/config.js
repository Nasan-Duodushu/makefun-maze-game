// Sunseed Orchard — levels, palette and tuning in one place.

export const VIEW = { width: 1280, height: 800 };
export const ORCHARD = { cx: 408, cy: 414, radius: 352, plaza: 46 };
export const CHART = { cx: 1046, cy: 308, radius: 138 };

export const LEVELS = [
  { name: "First Furrow", rings: 5, sectors: 16, bees: 1, beeEvery: 0.85, braid: 0.10 },
  { name: "Bee Lane", rings: 6, sectors: 20, bees: 2, beeEvery: 0.72, braid: 0.08 },
  { name: "The Sundial Crown", rings: 7, sectors: 24, bees: 3, beeEvery: 0.60, braid: 0.06 },
];

export const RULES = {
  seedsPerLevel: 3,
  chalkMarks: 3,
  shearsPerLevel: 1,
  stingPenaltySeconds: 10,
  compassSeconds: 3,
  compassCooldown: 8,
  moveSeconds: 0.16,
  seedScore: 150,
  levelScore: 500,
  parSecondsPerLevel: 150,
};

export const PALETTE = {
  paper: "#fbf3da",
  paperDeep: "#f3e5bd",
  ink: "#3d2c14",
  hedge: "#2e6b34",
  hedgeDark: "#1e4d26",
  hedgeLight: "#4c9450",
  path: "#f7ecc8",
  pathWalked: "#ffe3a1",
  sun: "#f5a623",
  sunCore: "#ffd166",
  coral: "#e4572e",
  bee: "#f2c230",
  sky: "#bfe3dd",
  panel: "#fff8e6",
  panelEdge: "#d9c48f",
  muted: "#8a744a",
};

export const STRINGS = {
  title: "SUNSEED ORCHARD",
  subtitle: "a turning hedge maze",
  goal: "Gather 3 sun-seeds, then slip out of the sun-gate.",
  controls: [
    "Arrows / WASD — walk (screen direction)",
    "Click a neighbouring cell — step there",
    "Space — chalk mark    X — shears (cut a hedge)",
    "C — compass ping    P — pause    M — mute",
  ],
  startHint: "Press Enter or click to begin",
  gateLocked: "The sun-gate is chained — it wants sun-seeds.",
  gateOpen: "The chain falls. The gate is open!",
  stung: "Stung! Back to your chalk mark (+10s).",
  noShears: "No shears left on this level.",
  cut: "Snip! A new way through the hedge.",
  chartTitle: "ORCHARD CHART",
  chartHint: "fills as you walk",
};
