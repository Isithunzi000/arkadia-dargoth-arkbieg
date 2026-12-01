import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoomInfoAdapter } from "../../src/arkbieg/adapters/roomInfo.js";

function setup() {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const events = {
    on: (e: string, l: (data: unknown) => void) => {
      let s = listeners.get(e);
      if (!s) listeners.set(e, (s = new Set()));
      s.add(l);
    },
    off: (e: string, l: (data: unknown) => void) => {
      listeners.get(e)?.delete(l);
    },
    emit: (e: string, d: unknown) => {
      for (const l of [...(listeners.get(e) ?? [])]) l(d);
    },
    count: (e: string) => listeners.get(e)?.size ?? 0,
  };
  const received: unknown[] = [];
  const unsubscribe = createRoomInfoAdapter(events, {
    noteRoomInfo: (info) => received.push(info),
  });
  return { events, received, unsubscribe };
}

test("room.info: pakiet przekazywany do sledzenia blokad", () => {
  const { events, received } = setup();
  const info = { map: { x: 1, y: 2, z: 0 } };
  events.emit("gmcp.room.info", info);
  assert.deepEqual(received, [info]);
});

test("room.info: wypisanie zdejmuje nasluch", () => {
  const { events, unsubscribe } = setup();
  assert.equal(events.count("gmcp.room.info"), 1);
  unsubscribe();
  assert.equal(events.count("gmcp.room.info"), 0);
});
