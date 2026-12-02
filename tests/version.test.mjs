// Kontrola spojnosci wersji ArkBieg (node:test, zero deps).
// Zrodlo prawdy: src/arkbieg/meta.ts (PLUGIN_VERSION). Musi byc rowne
// plugin.json metadata.version; gdy w releases/ sa zipy, tez nazwie
// najnowszego zipa i PLUGIN_VERSION wewnatrz zipa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const META = path.join(REPO, 'src/arkbieg/meta.ts');
const PLUGIN_JSON = path.join(REPO, 'src/arkbieg/plugin.json');
const RELEASES = path.join(REPO, 'releases');

function metaVersion() {
  const src = fs.readFileSync(META, 'utf8');
  const m = src.match(/PLUGIN_VERSION = "([^"]+)"/);
  assert.ok(m, 'meta.ts: brak PLUGIN_VERSION');
  return m[1];
}

function jsonVersion() {
  const j = JSON.parse(fs.readFileSync(PLUGIN_JSON, 'utf8'));
  return j.metadata.version;
}

function metaDescription() {
  const src = fs.readFileSync(META, 'utf8');
  const m = src.match(/PLUGIN_DESCRIPTION =\s*\n?\s*"([^"]+)"/);
  assert.ok(m, 'meta.ts: brak PLUGIN_DESCRIPTION');
  return m[1];
}

function jsonDescription() {
  const j = JSON.parse(fs.readFileSync(PLUGIN_JSON, 'utf8'));
  return j.metadata.description;
}

test('wersja: meta.ts rowna plugin.json', () => {
  assert.equal(metaVersion(), jsonVersion());
});

test('opis: meta.ts rowny plugin.json', () => {
  assert.equal(metaDescription(), jsonDescription());
});

test('wydanie: numer wersji przygotowany do wydania', () => {
  assert.equal(metaVersion(), '1.0.17');
});

test('paczka: najnowszy zip w releases/ zgodny z wersja (gdy zipy istnieja)', () => {
  if (!fs.existsSync(RELEASES)) return;
  const zips = fs.readdirSync(RELEASES).filter((f) => /^arkbieg_\d+(?:_\d+)*\.zip$/.test(f));
  if (zips.length === 0) return;
  const verCmp = (a, b) => {
    const pa = a.split('_').map(Number), pb = b.split('_').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pb[i] || 0) - (pa[i] || 0);
      if (d) return d;
    }
    return 0;
  };
  const latest = zips.sort((a, b) => verCmp(a.match(/_(\d+(?:_\d+)*)\.zip/)[1], b.match(/_(\d+(?:_\d+)*)\.zip/)[1]))[0];
  const zipVer = latest.match(/_(\d+(?:_\d+)*)\.zip/)[1].replace(/_/g, '.');
  assert.equal(zipVer, metaVersion(), `zip ${latest} nie zgadza sie z meta.ts`);
});
