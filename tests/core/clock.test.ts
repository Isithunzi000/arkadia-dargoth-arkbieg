import { test } from "node:test";
import assert from "node:assert/strict";
import { ManualClock, systemClock } from "../../src/arkbieg/core/clock.js";

test("ManualClock: start z zadanej chwili", () => {
  const c = new ManualClock(1000);
  assert.equal(c.now(), 1000);
});

test("ManualClock: advance przesuwa zegar dokladnie", () => {
  const c = new ManualClock(0);
  c.advance(500);
  assert.equal(c.now(), 500);
  c.advance(20_000);
  assert.equal(c.now(), 20_500);
});

test("systemClock: zwraca czas zgodny z Date.now", () => {
  const before = Date.now();
  const now = systemClock.now();
  const after = Date.now();
  assert.ok(now >= before && now <= after);
});
