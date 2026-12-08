// Kontrola budowania paczki strony Pages (node:test, zero deps).
// scripts/build.js wybiera semantycznie najnowszy zip z releases/,
// weryfikuje spojnosc wersji (nazwa zipa == PLUGIN_VERSION ==
// plugin.json metadata.version) i buduje dist/ z bundlem + index.json.
// Katalogi robocze sa nadpisywalne zmiennymi srodowiskowymi wylacznie
// pod testy; workflow nie ustawia ich i dostaje domysly wzgledne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import buildjs from '../scripts/build.js';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SCRIPT = path.join(REPO, 'scripts', 'build.js');
const FIXTURE_BAD = path.join(REPO, 'tests', 'fixtures', 'arkbieg_1_0_98.zip');
const REAL_LATEST = path.join(REPO, 'releases', 'arkbieg_1_0_23.zip');

const { splitZip, verCmp, pickLatestByPlugin } = buildjs;

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'arkbieg-pages-'));
}

function runBuild(dirs) {
  const env = { ...process.env };
  if (dirs.releases) env.PAGES_RELEASES_DIR = dirs.releases;
  if (dirs.dist) env.PAGES_DIST_DIR = dirs.dist;
  if (dirs.tmp) env.PAGES_TMP_DIR = dirs.tmp;
  return spawnSync(process.execPath, [SCRIPT], { env, encoding: 'utf8' });
}

test('splitZip: parsuje poprawna nazwe zipa', () => {
  assert.deepEqual(splitZip('arkbieg_1_0_23.zip'), { name: 'arkbieg', ver: [1, 0, 23] });
});

test('splitZip: odrzuca nazwe bez numeru wersji', () => {
  assert.equal(splitZip('arkbieg.zip'), null);
  assert.equal(splitZip('arkbieg_x_y.zip'), null);
});

test('verCmp: porownanie semantyczne, nie alfabetyczne', () => {
  assert.ok(verCmp([1, 0, 23], [1, 0, 9]) < 0, '1.0.23 nowsze niz 1.0.9');
  assert.ok(verCmp([1, 0, 9], [1, 0, 23]) > 0);
  assert.equal(verCmp([1, 0, 23], [1, 0, 23]), 0);
  assert.ok(verCmp([1, 0, 23], [1, 0, 21, 0]) === 0, 'dopelnienie zerami');
});

test('pickLatestByPlugin: wybiera najnowszy semantycznie per plugin', () => {
  const picked = pickLatestByPlugin([
    'arkbieg_1_0_9.zip',
    'arkbieg_1_0_23.zip',
    'arkbieg_1_0_10.zip',
    'inny_2_0_0.zip',
    'zepsuty.zip',
  ]);
  assert.equal(picked.get('arkbieg'), 'arkbieg_1_0_23.zip');
  assert.equal(picked.get('inny'), 'inny_2_0_0.zip');
  assert.equal(picked.size, 2, 'nieparsowalne nazwy pomija');
});

test('build: pusty katalog releases odmawia budowania', () => {
  const releases = tmpDir();
  const dist = tmpDir();
  const res = runBuild({ releases, dist, tmp: tmpDir() });
  assert.equal(res.status, 1, `oczekiwany odmowny kod 1, otrzymano ${res.status}: ${res.stderr}`);
  assert.match(res.stderr, /brak zipow/);
  assert.equal(fs.existsSync(path.join(dist, 'index.json')), false, 'pustego dist nie wolno publikowac');
});

test('build: niespojnosc wersji w zipie przerywa build', () => {
  const releases = tmpDir();
  const dist = tmpDir();
  fs.copyFileSync(FIXTURE_BAD, path.join(releases, 'arkbieg_1_0_98.zip'));
  const res = runBuild({ releases, dist, tmp: tmpDir() });
  assert.equal(res.status, 1, `oczekiwany kod 1, otrzymano ${res.status}: ${res.stderr}`);
  assert.match(res.stderr, /niespojnosc wersji/);
});

test('build: prawdziwy zip buduje dist z bundlem i index.json', (t) => {
  if (!fs.existsSync(REAL_LATEST)) return t.skip('brak releases/arkbieg_1_0_23.zip w kopii');
  const releases = tmpDir();
  const dist = tmpDir();
  fs.copyFileSync(REAL_LATEST, path.join(releases, 'arkbieg_1_0_23.zip'));
  const res = runBuild({ releases, dist, tmp: tmpDir() });
  assert.equal(res.status, 0, `oczekiwany kod 0, otrzymano ${res.status}: ${res.stderr}`);

  const bundle = fs.readFileSync(path.join(dist, 'arkbieg.js'), 'utf8');
  assert.match(bundle, /1\.0\.23/, 'bundle zawiera wersje 1.0.23');

  const index = JSON.parse(fs.readFileSync(path.join(dist, 'index.json'), 'utf8'));
  assert.equal(index.plugins.length, 1);
  assert.equal(index.plugins[0].name, 'arkbieg');
  assert.equal(index.plugins[0].zip, 'arkbieg_1_0_23.zip');
  assert.equal(index.plugins[0].file, 'arkbieg.js');
  assert.ok(Number(index.plugins[0].kb) > 0, 'rozmiar bundla w KB');
  assert.ok(!isNaN(Date.parse(index.built)), 'pole built to data ISO');
});