import { test } from "node:test";
import assert from "node:assert/strict";
import { createTextSignalsAdapter } from "../../src/arkbieg/adapters/textSignals.js";
import { createMockTriggers, createRecorder } from "./helpers.js";

function setup() {
  const triggers = createMockTriggers();
  const sit = createRecorder<[]>();
  const stand = createRecorder<[]>();
  const unsubscribe = createTextSignalsAdapter(triggers, {
    noteSit: sit.fn,
    noteStand: stand.fn,
  });
  return { triggers, sit, stand, unsubscribe };
}

test("sygnaly: siadanie i wstawanie notowane osobno", () => {
  const { triggers, sit, stand } = setup();
  triggers.fire("Siadasz.");
  triggers.fire("Wstajesz.");
  assert.equal(sit.calls.length, 1);
  assert.equal(stand.calls.length, 1);
});

test("sygnaly: linie ruchu nie sa sygnalem (tempo mierzy mapMove)", () => {
  const { triggers, sit, stand } = setup();
  triggers.fire("Ruszasz marszem na polnoc.");
  triggers.fire("Ruszasz biegiem na polnoc, lecz geste krzaki zatrzymuja cie.");
  assert.equal(sit.calls.length, 0);
  assert.equal(stand.calls.length, 0);
});

test("sygnaly: niespasowane linie nie wywoluja zadnych sygnalow", () => {
  const { triggers, sit, stand } = setup();
  triggers.fire("Jestes bardzo zmeczony.");
  triggers.fire("Cos calkiem innego.");
  assert.equal(sit.calls.length, 0);
  assert.equal(stand.calls.length, 0);
});

test("sygnaly: wypisanie usuwa triggery po tagu", () => {
  const { triggers, unsubscribe } = setup();
  const tags = triggers.registered.map((t) => t.tag);
  assert.ok(tags.every((t) => t === "arkbieg-signals"));
  assert.ok(tags.length >= 2);
  unsubscribe();
  assert.deepEqual(triggers.removedTags(), ["arkbieg-signals"]);
});
