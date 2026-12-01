#!/usr/bin/env node
/**
 * Kontrola pasywnosci: plugin ArkBieg nie wolno wysylac komend do gry.
 * Skan zrodla i zbudowanego pakietu pod katem interfejsow wysylki
 * klienta (CommandApi.send, commandHooks, walkModes, zdarzenie
 * sendCommand, wysylka GMCP). Wykrycie wzorca = blad.
 *
 * Skrypt samosprawdzajacy sie: najpierw dowodzi, ze wykrywa
 * naruszenie na probce, potem skanuje realne pliki (niepusty
 * skan, zadnych trafien).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const FORBIDDEN = [
  { re: /\bsendCommand\b/, label: "sendCommand" },
  { re: /\bcommandHooks\b/, label: "commandHooks" },
  { re: /\bwalkModes\b/, label: "walkModes" },
  { re: /\bcommand\s*\.\s*send\s*\(/, label: "command.send(" },
  { re: /api\s*\.\s*command\b/, label: "api.command" },
  { re: /gmcp\s*\.\s*send\b/, label: "gmcp.send" },
];

const VIOLATION_SAMPLE = `// probka z naruszeniem do samosprawdzenia skanera
api.command.send("polnoc");
`;

function scanText(name, text) {
  const hits = [];
  for (const { re, label } of FORBIDDEN) {
    if (re.test(text)) hits.push(label);
  }
  return { name, hits };
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.name.endsWith(".ts")) yield full;
  }
}

// 1. Samosprawdzenie: skaner MUSI wykryc probke (dowod, ze nie jest slepy).
const sample = scanText("probka", VIOLATION_SAMPLE);
if (sample.hits.length === 0) {
  console.error("BLAD: skaner nie wykryl jawnej probki naruszenia");
  process.exit(1);
}

// 2. Zrodla pluginu.
const targets = [];
for (const full of walk(path.join(REPO, "src/arkbieg"))) {
  targets.push(full);
}
// 3. Zbudowany pakiet.
const bundlePath = path.join(REPO, "build/arkbieg/index.ts");
if (!fs.existsSync(bundlePath)) {
  console.error("BLAD: brak build/arkbieg/index.ts — najpierw npm run bundle");
  process.exit(1);
}
targets.push(bundlePath);

const allHits = targets.map((t) => scanText(path.relative(REPO, t), fs.readFileSync(t, "utf8")));
const dirty = allHits.filter((r) => r.hits.length > 0);
if (dirty.length > 0) {
  for (const r of dirty) console.error(`BLAD: ${r.name}: ${r.hits.join(", ")}`);
  process.exit(1);
}
console.log(`Kontrola pasywnosci: czysto (${targets.length} plikow, ${FORBIDDEN.length} wzorcow).`);
