import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rangeCircle,
  type RangeViewState,
  type RangeSnapshot,
} from "../../src/arkbieg/ui/maprange.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";
import type { MapOverlayShape } from "plugin-api";

const RISE_MOTION: Prediction = { kind: "rise-motion", locToBlock: 14, secToBlock: 98_000 };
const ROOM = { x: 5, y: 7, area: 10, z: 0 };

// Zwężenie do wariantu circle — pozostałe warianty to błąd testu.
function circleOf(shape: MapOverlayShape | null): Extract<MapOverlayShape, { type: "circle" }> {
  if (!shape || shape.type !== "circle") throw new Error("oczekiwany okrąg");
  return shape;
}

function view(over: Partial<RangeViewState> = {}): RangeViewState {
  return {
    currentRoomId: 42,
    areaId: 10,
    z: 0,
    getRoom: () => ({ ...ROOM }),
    ...over,
  };
}

function snap(over: Partial<RangeSnapshot> = {}): RangeSnapshot {
  return { enabled: true, prediction: RISE_MOTION, ...over };
}

test("zasieg: w ruchu ze wzrostem rysuje okrag o promieniu lokacji do blokady", () => {
  const shape = circleOf(rangeCircle(snap(), view()));
  assert.equal(shape.cx, 5);
  assert.equal(shape.cy, 7);
  assert.equal(shape.radius, 14);
});

test("zasieg: sam obrys - bez wypelnienia, przerwana linia (nie zaslania mapy)", () => {
  const shape = circleOf(rangeCircle(snap(), view()));
  assert.equal(shape.paint.fill, undefined); // brak wypelnienia (alfa nie gwarantowana w rendererze)
  assert.equal(shape.paint.stroke, "#ff2a2a");
  assert.ok(Array.isArray(shape.paint.dash) && shape.paint.dash.length >= 2);
  assert.ok((shape.paint.strokeWidth ?? 0) > 0);
  assert.equal(shape.paint.alpha, undefined); // polegamy wylacznie na obrysie
});

test("zasieg: promien zacisniety do sensownego maksimum na ekranie", () => {
  const huge: Prediction = { kind: "rise-motion", locToBlock: 400, secToBlock: 400_000 };
  const shape = circleOf(rangeCircle(snap({ prediction: huge }), view()));
  assert.ok(shape.radius <= 25, `promien ${shape.radius} powyzej limitu`);
  assert.ok(shape.radius >= 1);
  const small: Prediction = { kind: "rise-motion", locToBlock: 3, secToBlock: 3_000 };
  const shape2 = circleOf(rangeCircle(snap({ prediction: small }), view()));
  assert.equal(shape2.radius, 3); // ponizej limitu bez zmian
});

test("zasieg: wylaczone w ustawieniach = brak rysowania", () => {
  assert.equal(rangeCircle(snap({ enabled: false }), view()), null);
});

test("zasieg: brak rysowania poza ruchem ze wzrostem", () => {
  const none: Prediction = { kind: "none" };
  const recovery: Prediction = { kind: "recovery", secToFull: 60_000 };
  const riseRest: Prediction = { kind: "rise-stationary", secToBlock: 120_000 };
  assert.equal(rangeCircle(snap({ prediction: none }), view()), null);
  assert.equal(rangeCircle(snap({ prediction: recovery }), view()), null);
  assert.equal(rangeCircle(snap({ prediction: riseRest }), view()), null);
});

test("zasieg: promien zero (poziom 9/9) = brak rysowania", () => {
  const atBlock: Prediction = { kind: "rise-motion", locToBlock: 0, secToBlock: 0 };
  assert.equal(rangeCircle(snap({ prediction: atBlock }), view()), null);
});

test("zasieg: brak pokoju = brak rysowania", () => {
  assert.equal(
    rangeCircle(snap(), view({ currentRoomId: undefined })),
    null,
  );
  assert.equal(
    rangeCircle(snap(), view({ getRoom: () => null })),
    null,
  );
});

test("zasieg: rysowane tylko na wyswietlanym obszarze i poziomie", () => {
  assert.equal(rangeCircle(snap(), view({ areaId: 11 })), null); // inny obszar
  assert.equal(rangeCircle(snap(), view({ z: 1 })), null); // inny poziom
  assert.equal(
    rangeCircle(snap(), view({ getRoom: () => ({ ...ROOM, area: 11 }) })),
    null, // pokoj z innego obszaru
  );
});

test("zasieg: postac zwracana do adaptera mapy bez zbednych pol", () => {
  const shape = circleOf(rangeCircle(snap(), view()));
  assert.deepEqual(Object.keys(shape).sort(), ["cx", "cy", "layer", "paint", "radius", "type"]);
});
