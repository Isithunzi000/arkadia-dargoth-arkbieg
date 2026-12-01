import { test } from "node:test";
import assert from "node:assert/strict";
import { createMapMoveAdapter } from "../../src/arkbieg/adapters/mapMove.js";
import { createMockEvents, createRecorder } from "./helpers.js";

test("mapMove: zdarzenie wejscia na lokacje notowane do pomiaru tempa", () => {
  const events = createMockEvents();
  const recorder = createRecorder<[]>();
  createMapMoveAdapter(events, { noteMove: recorder.fn });
  events.emit("mapMove", {});
  events.emit("mapMove", {});
  assert.equal(recorder.calls.length, 2);
});

test("mapMove: wypisanie odcina dalsze zdarzenia", () => {
  const events = createMockEvents();
  const recorder = createRecorder<[]>();
  const unsubscribe = createMapMoveAdapter(events, { noteMove: recorder.fn });
  events.emit("mapMove", {});
  unsubscribe();
  assert.equal(events.listenerCount("mapMove"), 0);
  events.emit("mapMove", {});
  assert.equal(recorder.calls.length, 1);
});
