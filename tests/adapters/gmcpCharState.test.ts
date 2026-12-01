import { test } from "node:test";
import assert from "node:assert/strict";
import { createGmcpCharStateAdapter } from "../../src/arkbieg/adapters/gmcpCharState.js";
import { createMockEvents, createRecorder } from "./helpers.js";

function setup() {
  const events = createMockEvents();
  const recorder = createRecorder<[number]>();
  const unsubscribe = createGmcpCharStateAdapter(events, {
    setLevel: recorder.fn,
  });
  return { events, recorder, unsubscribe };
}

test("gmcp.char.state: wartosc fatigue trafia do silnika", () => {
  const { events, recorder } = setup();
  events.emit("gmcp.char.state", { fatigue: 6 });
  assert.deepEqual(recorder.calls, [[6]]);
});

test("gmcp.char.state: czesciowe dane bez fatigue sa pomijane (scalane, nie zerowane)", () => {
  const { events, recorder } = setup();
  events.emit("gmcp.char.state", { fatigue: 4 });
  events.emit("gmcp.char.state", { hp: 100, mana: 50 });
  assert.deepEqual(recorder.calls, [[4]]);
});

test("gmcp.char.state: fatigue nie-liczbowe jest odrzucane", () => {
  const { events, recorder } = setup();
  events.emit("gmcp.char.state", { fatigue: "zmeczony" });
  events.emit("gmcp.char.state", { fatigue: NaN });
  events.emit("gmcp.char.state", null);
  assert.deepEqual(recorder.calls, []);
});

test("gmcp.char.state: wypisanie odcina dalsze zdarzenia", () => {
  const { events, recorder, unsubscribe } = setup();
  events.emit("gmcp.char.state", { fatigue: 3 });
  unsubscribe();
  assert.equal(events.listenerCount("gmcp.char.state"), 0);
  events.emit("gmcp.char.state", { fatigue: 7 });
  assert.deepEqual(recorder.calls, [[3]]);
});
