#!/usr/bin/env node
/**
 * Straznik anonimowosci repo.
 * Sprawdza wszystkie sledzone pliki (poza samym skryptem i ZASADY.md,
 * gdzie lista jest zdefiniowana) pod katem:
 *  - imion/nickow postaci (denylist),
 *  - wzorcow sekretow (tokeny GitHub, klucze prywatne, e-maile),
 *  - identyfikatorow sesji z logow.
 * Wyjscie niezerowe = naruszenie. Uruchamiany w CI na kazdym pushu.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const DENY = [
  // imiona postaci z analizowanych logow (litery bez diakrytykow,
  // case-insensitive; wymagane granice slowa, zeby nie lapac podciagow)
  /\b([usunieto-dane-wrazliwe]|[usunieto-dane-wrazliwe]|[usunieto-dane-wrazliwe]|[usunieto-dane-wrazliwe]|[usunieto-dane-wrazliwe]|[usunieto-dane-wrazliwe])\b/i,
  // sekrety
  /github_pat_[A-Za-z0-9]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/,
  // identyfikatory sesji logow
  /session_\d{10,}/,
];

const SELF = new Set(["scripts/check-anon.mjs", "docs/ZASADY.md"]);

function trackedFiles() {
  return execSync("git ls-files", { encoding: "utf8" })
    .split("\n")
    .filter((f) => f && !SELF.has(f));
}

let violations = 0;
for (const file of trackedFiles()) {
  let content;
  try {
    content = readFileSync(file, "utf8");
  } catch {
    continue; // binaria itp.
  }
  DENY.forEach((re, idx) => {
    if (re.test(content)) {
      console.error(`NARUSZENIE: ${file} (regula ${idx}: ${re})`);
      violations++;
    }
  });
}

if (violations) {
  console.error(`\nStraznik anonimowosci: ${violations} naruszen.`);
  process.exit(1);
}
console.log("Straznik anonimowosci: czysto.");
