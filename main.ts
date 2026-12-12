// Sunseed Orchard hand-in (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes the
// judge's dossier.json with the kit's vendored buildDossier.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: text size shapes the dossier bytes, the rest mirror the
// scorer's refusals so a local run fails the way the grader would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(root, name);
  if (!existsSync(from)) throw new Error(name + "/ is missing beside main.ts");
  cpSync(from, join(outDir, name), { recursive: true });
}

mkdirSync(outDir, { recursive: true });
copyTree("game");
copyTree("screenshots");
try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log("dossier.json written (" + dossier.length + " bytes)");
} catch (err) {
  if (err instanceof DossierError) {
    console.error("dossier refused: " + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
