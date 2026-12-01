import { test } from "node:test";
import assert from "node:assert/strict";
import { createTextSignalsAdapter } from "../../src/arkbieg/adapters/textSignals.js";
import { createMockTriggers, createRecorder } from "./helpers.js";

function setup() {
  const triggers = createMockTriggers();
  const pace = createRecorder<[string]>();
  const blocked = createRecorder<[]>();
  const sit = createRecorder<[]>();
  const stand = createRecorder<[]>();
  const unsubscribe = createTextSignalsAdapter(triggers, {
    setGamePace: pace.fn,
    noteBlockedMove: blocked.fn,
    noteSit: sit.fn,
    noteStand: stand.fn,
  });
  return { triggers, pace, blocked, sit, stand, unsubscribe };
}

test("sygnaly: komunikat ruchu wyznacza tempo gry", () => {
  const { triggers, pace } = setup();
  triggers.fire("Ruszasz marszem na polnoc.");
  triggers.fire("Ruszasz szybkim biegiem na poludnie.");
  triggers.fire("Ruszasz razno na wschod.");
  assert.deepEqual(pace.calls, [["marszem"], ["szybkim biegiem"], ["razno"]]);
});

test("sygnaly: zablokowany ruch notowany jako blokada, nie jako tempo", () => {
  const { triggers, pace, blocked } = setup();
  triggers.fire("Ruszasz biegiem na polnoc, lecz geste krzaki zatrzymuja cie.");
  assert.equal(pace.calls.length, 0);
  assert.equal(blocked.calls.length, 1);
});

test("sygnaly: linia bez kropki konczacej nie jest ruchem", () => {
  const { triggers, pace, blocked } = setup();
  triggers.fire("Ruszasz biegiem na polnoc");
  assert.equal(pace.calls.length, 0);
  assert.equal(blocked.calls.length, 0);
});

test("sygnaly: siadanie i wstawanie notowane osobno", () => {
  const { triggers, sit, stand } = setup();
  triggers.fire("Siadasz.");
  triggers.fire("Wstajesz.");
  assert.equal(sit.calls.length, 1);
  assert.equal(stand.calls.length, 1);
});

test("sygnaly: niespasowane linie nie wywołuja zadnych sygnalow", () => {
  const { triggers, pace, blocked, sit, stand } = setup();
  triggers.fire("Jestes bardzo zmeczony.");
  triggers.fire("Podazasz za kims na polnoc.");
  triggers.fire("Cos calkiem innego.");
  assert.equal(pace.calls.length, 0);
  assert.equal(blocked.calls.length, 0);
  assert.equal(sit.calls.length, 0);
  assert.equal(stand.calls.length, 0);
});

test("sygnaly: wypisanie usuwa triggery po tagu", () => {
  const { triggers, unsubscribe } = setup();
  const tags = triggers.registered.map((t) => t.tag);
  assert.ok(tags.every((t) => t === "arkbieg-signals"));
  assert.ok(tags.length >= 4);
  unsubscribe();
  assert.deepEqual(triggers.removedTags(), ["arkbieg-signals"]);
});
