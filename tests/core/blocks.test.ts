import { test } from "node:test";
import assert from "node:assert/strict";
import { BlockTracker, roomKey } from "../../src/arkbieg/core/blocks.js";
import { ManualClock } from "../../src/arkbieg/core/clock.js";

const ROOM_A = { map: { domain: "d1", x: 10, y: 20, z: 0 } };
const ROOM_B = { map: { domain: "d1", x: 11, y: 20, z: 0 } };
const ROOM_A2 = { map: { x: 10, y: 20, z: 0, domain: "d1" } }; // ten sam pokój, inna kolejność pól

test("blokady: identyfikator lokacji ze wspolrzednych gmcp.room.info", () => {
  assert.equal(roomKey(ROOM_A), roomKey(ROOM_A2));
  assert.notEqual(roomKey(ROOM_A), roomKey(ROOM_B));
  assert.notEqual(roomKey(ROOM_A), roomKey({ map: { domain: "d2", x: 10, y: 20, z: 0 } }));
});

test("blokady: dane bez mapy nie daja identyfikatora", () => {
  assert.equal(roomKey(null), null);
  assert.equal(roomKey("x"), null);
  assert.equal(roomKey({}), null);
  assert.equal(roomKey({ map: null }), null);
  assert.equal(roomKey({ map: {} }), null);
});

test("blokady: krok potwierdzony zmiana lokacji nie jest blokada", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now());
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  b.noteRoomInfo(ROOM_B);
  assert.equal(b.blockedCount(), 0);
});

test("blokady: proba ruchu bez zmiany lokacji jest blokada", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now());
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  b.noteRoomInfo(ROOM_A); // ta sama lokacja — ruch nie doszedł do skutku
  assert.equal(b.blockedCount(), 1);
});

test("blokady: nadmiar prob ponad jedna zmiane lokacji to blokady", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now());
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt(); // zablokowane
  b.noteMoveAttempt(); // zablokowane
  b.noteMoveAttempt(); // udane — jedna zmiana lokacji
  b.noteRoomInfo(ROOM_B);
  assert.equal(b.blockedCount(), 2);
});

test("blokady: timeout rozlicza ostatnia probe bez zadnej odpowiedzi", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now(), 5000);
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  clock.advance(6000);
  b.settle();
  assert.equal(b.blockedCount(), 1);
  // po rozliczeniu brak podwójnego naliczenia
  b.settle();
  assert.equal(b.blockedCount(), 1);
});

test("blokady: przed timeoutem brak rozliczenia", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now(), 5000);
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  clock.advance(4000);
  b.settle();
  assert.equal(b.blockedCount(), 0);
});

test("blokady: pakiet bez mapy nie rozlicza oczekujacych prob", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now());
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  b.noteRoomInfo({ exits: ["n", "s"] }); // brak mapy — ignorowany
  assert.equal(b.blockedCount(), 0);
  clock.advance(6000);
  b.settle();
  assert.equal(b.blockedCount(), 1);
});

test("blokady: pierwsza znana lokacja nie rozlicza prob sprzed niej", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now());
  b.noteMoveAttempt(); // próba bez znanej wcześniej lokacji odniesienia
  b.noteRoomInfo(ROOM_A);
  assert.equal(b.blockedCount(), 0);
});

test("blokady: reset zeruje licznik", () => {
  const clock = new ManualClock(0);
  const b = new BlockTracker(() => clock.now());
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  b.noteRoomInfo(ROOM_A);
  assert.equal(b.blockedCount(), 1);
  b.reset();
  assert.equal(b.blockedCount(), 0);
  b.noteRoomInfo(ROOM_A);
  b.noteMoveAttempt();
  b.noteRoomInfo(ROOM_B);
  assert.equal(b.blockedCount(), 0); // po resecie czysta historia
});
