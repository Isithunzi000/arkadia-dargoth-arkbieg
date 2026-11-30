#!/usr/bin/env node
/**
 * Straznik anonimowosci — skanuje pliki sledzone przez gita pod katem
 * danych wrazliwych i wzorcow sekretow. Wyjscie 0 = czysto, 1 = naruszenie
 * (blokuje push przez CI oraz lokalne uruchomienia przed commitem).
 *
 * Zasada projektowa: repo NIE zawiera danych wrazliwych, wiec lista
 * blokowanych danych rowniez ich nie zawiera. Imiona postaci sa
 * przechowywane wylacznie jako solone skroty SHA-256 (sol ponizej).
 * Skaner dzieli tekst na slowa, soli i skraca kazde, porownujac ze
 * zbiorem zabronionych skrotow. Wzorce sekretow (tokeny GitHub, klucze,
 * e-maile, identyfikatory sesji) to wzorce generyczne — nie dane.
 */

import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const SALT = "arkbieg-anon-v1-e51d6bd919f80c61";

/** Skroty SHA-256(sol + "|" + slowo); zrodlowe slowa NIE sa przechowywane. */
const NAME_HASHES = new Set([
  "17d36a6843739420ca97712c93c5414d895f53e994c60386f1767a276ff2656b",
  "62f4bf5bc9361137f265a769d5e023f3a3b7a722d0eb92f94edbbb0bbaeeb532",
  "a55f36caa0cfb66804124c396a342d17376b21e5a960b9882ee92ed312308f8a",
  "a63f7a525f2c0cfa32e3b30af093c319d4f851e61866537d5776051d668f0889",
  "a721d324b9812636f09adaacb3c6b633b2c71e03cd289dd9acd1e306aff761c9",
  "da32177f6e3874b45dda921ef3036125b4d0e7595c46b0e55471de94499fc40d",
]);

/** Wzorce generyczne — sekrety i identyfikatory, nie dane osobowe. */
const PATTERNS = [
  { re: /github_pat_[A-Za-z0-9_]{20,}/i, label: "token GitHub (github_pat_)" },
  { re: /\bgh[pousr]_[A-Za-z0-9]{20,}/i, label: "token GitHub (gh*_)" },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: "klucz prywatny" },
  { re: /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/, label: "adres e-mail" },
  { re: /\bsession_\d{10,}\b/, label: "identyfikator sesji" },
];

const WORD_RE = /[a-ząćęłńóśźż0-9_]+/gi;

function trackedFiles() {
  const out = execSync("git ls-files", { encoding: "utf8" });
  return out.split("\n").filter(Boolean).filter((f) => f !== "scripts/check-anon.mjs");
}

function scanFile(path) {
  const problems = [];
  const text = readFileSync(path, "utf8");
  for (const { re, label } of PATTERNS) {
    if (re.test(text)) problems.push(`regula: ${label}`);
  }
  WORD_RE.lastIndex = 0;
  let m;
  while ((m = WORD_RE.exec(text)) !== null) {
    const word = m[0].toLowerCase();
    const h = createHash("sha256").update(`${SALT}|${word}`).digest("hex");
    if (NAME_HASHES.has(h)) {
      problems.push("regula: zakazane slowo (hash)");
      break;
    }
  }
  return problems;
}

const files = trackedFiles();
let bad = 0;
for (const f of files) {
  const problems = scanFile(f);
  if (problems.length > 0) {
    bad++;
    console.error(`NARUSZENIE: ${f}`);
    for (const p of problems) console.error(`  - ${p}`);
  }
}

if (bad > 0) {
  console.error(`\nStraznik anonimowosci: ${bad} naruszen.`);
  process.exit(1);
}
console.log("Straznik anonimowosci: czysto.");
