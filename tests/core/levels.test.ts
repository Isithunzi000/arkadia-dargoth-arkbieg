import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LEVEL_NAMES,
  LEVEL_NAMES_ASCII,
  levelName,
  levelFromAscii,
  trendBand,
} from "../../src/arkbieg/core/levels.js";

test("skala: 10 poziomow z nazwami w mianowniku", () => {
  assert.equal(LEVEL_NAMES.length, 10);
  assert.equal(LEVEL_NAMES[0], "w pełni wypoczęty");
  assert.equal(LEVEL_NAMES[1], "wypoczęty");
  assert.equal(LEVEL_NAMES[2], "trochę zmęczony");
  assert.equal(LEVEL_NAMES[3], "zmęczony");
  assert.equal(LEVEL_NAMES[4], "bardzo zmęczony");
  assert.equal(LEVEL_NAMES[5], "nieco wyczerpany");
  assert.equal(LEVEL_NAMES[6], "wyczerpany");
  assert.equal(LEVEL_NAMES[7], "bardzo wyczerpany");
  assert.equal(LEVEL_NAMES[8], "wycieńczony");
  assert.equal(LEVEL_NAMES[9], "całkowicie wycieńczony");
});

test("skala: warianty ASCII pasuja do wariantow wyswietlanych", () => {
  assert.equal(LEVEL_NAMES_ASCII.length, 10);
  for (let i = 0; i < 10; i++) {
    assert.match(LEVEL_NAMES_ASCII[i], /^[a-z ]+$/);
  }
});

test("levelName: zwraca nazwe dla indeksu", () => {
  assert.equal(levelName(0), "w pełni wypoczęty");
  assert.equal(levelName(5), "nieco wyczerpany");
  assert.equal(levelName(9), "całkowicie wycieńczony");
});

test("levelName: zaciska wartosci spoza zakresu", () => {
  assert.equal(levelName(-3), "w pełni wypoczęty");
  assert.equal(levelName(12), "całkowicie wycieńczony");
});

test("levelFromAscii: mapuje komunikat serwera na poziom", () => {
  assert.equal(levelFromAscii("w pelni wypoczety"), 0);
  assert.equal(levelFromAscii("wypoczety"), 1);
  assert.equal(levelFromAscii("zmeczony"), 3);
  assert.equal(levelFromAscii("nieco wyczerpany"), 5);
  assert.equal(levelFromAscii("calkowicie wycienczony"), 9);
});

test("levelFromAscii: nie zgaduje - nieznany wzorzec daje null", () => {
  assert.equal(levelFromAscii("bardzo zmeczony"), null);
  assert.equal(levelFromAscii(""), null);
  assert.equal(levelFromAscii("zmęczony"), null);
});

test("trendBand: progi kolorow zgodne ze skala", () => {
  assert.equal(trendBand(0), "ok");
  assert.equal(trendBand(3), "ok");
  assert.equal(trendBand(4), "warn");
  assert.equal(trendBand(6), "warn");
  assert.equal(trendBand(7), "danger");
  assert.equal(trendBand(9), "danger");
});
