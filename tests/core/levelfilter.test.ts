import { test } from "node:test";
import assert from "node:assert/strict";
import { AlphaBetaFilter } from "../../src/arkbieg/core/levelFilter.js";

test("filtr: pierwszy pomiar inicjuje stan bez szybkosci", () => {
  const f = new AlphaBetaFilter();
  f.update(3, 0);
  assert.equal(f.level(), 3);
  assert.equal(f.ratePerMs(), 0);
});

test("filtr: dwa pomiary w gore daja dodatnia szybkosc", () => {
  const f = new AlphaBetaFilter();
  f.update(0, 0);
  f.update(1, 10_000);
  assert.ok(f.ratePerMs() > 0);
  assert.ok(f.level()! > 0.5 && f.level()! < 1);
});

test("filtr: stale odczyty zeruja szybkosc", () => {
  const f = new AlphaBetaFilter();
  f.update(5, 0);
  f.update(5, 10_000);
  f.update(5, 20_000);
  assert.equal(f.ratePerMs(), 0);
  assert.ok(Math.abs(f.level()! - 5) < 1e-9);
});

test("filtr: reset czysci stan", () => {
  const f = new AlphaBetaFilter();
  f.update(0, 0);
  f.update(9, 10_000);
  f.reset();
  assert.equal(f.level(), null);
  assert.equal(f.ratePerMs(), 0);
});

test("filtr: spadek daje ujemna szybkosc", () => {
  const f = new AlphaBetaFilter();
  f.update(9, 0);
  f.update(8, 10_000);
  assert.ok(f.ratePerMs() < 0);
});

test("filtr: poziom trzymany w skali 0-9", () => {
  const f = new AlphaBetaFilter();
  f.update(9, 0);
  f.update(9, 10_000);
  f.update(9, 20_000);
  assert.ok(f.level()! <= 9);
});

test("filtr: przejscie w tej samej milisekundzie liczy sie do szybkosci", () => {
  const f = new AlphaBetaFilter();
  f.update(3, 1_000);
  f.update(4, 1_000); // burst zdarzen — dt = 0
  // impuls przejscia nie moze zginac: kierunek ma go zobaczyc;
  // poziom to estymata wygladzona (0.8 x innowacja), nie kopia odczytu
  assert.ok(f.ratePerMs() > 0);
  assert.ok(f.level()! > 3.5 && f.level()! <= 4);
});
