import { test } from "node:test";
import assert from "node:assert/strict";
import {
  markerKind,
  markerShapes,
  type MarkerSnapshot,
  type MarkerViewState,
} from "../../src/arkbieg/ui/mapmarker.js";
import type { Prediction } from "../../src/arkbieg/core/prediction.js";
import type { MapOverlayShape } from "plugin-api";

const ROOM = { x: 5, y: 7, area: 10, z: 0 };
const RECOVERY: Prediction = { kind: "recovery", secToFull: 60_000 };
const NONE: Prediction = { kind: "none" };
const RISE_MOTION: Prediction = { kind: "rise-motion", locToBlock: 5, secToBlock: 10_000 };
const RISE_STATIONARY: Prediction = { kind: "rise-stationary", secToBlock: 10_000 };

// Krzywa parametryczna serca (jednostki k = size/32):
// szerokosc = 32k = size; wysokosc = 28.6066k; szczyty lukow (+-5.657, 14.303);
// wciecie u gory (0.277, 9.009); dolny czubek (0, -14.303).
const W = 32;
const H = 28.606601717798213;
const LOBE_X = 5.65685424949238;
const LOBE_Y = 14.303300858899107;

function polygonOf(shape: MapOverlayShape): Extract<MapOverlayShape, { type: "polygon" }> {
  if (shape.type !== "polygon") throw new Error("oczekiwany wielokat");
  return shape;
}

function view(over: Partial<MarkerViewState> = {}): MarkerViewState {
  return {
    currentRoomId: 42,
    areaId: 10,
    z: 0,
    getRoom: () => ({ ...ROOM }),
    settings: { roomSize: 0.6 },
    ...over,
  };
}

function snap(over: Partial<MarkerSnapshot> = {}): MarkerSnapshot {
  return { enabled: true, level: 9, prediction: NONE, blinkOn: true, ...over };
}

function heart(s: MarkerSnapshot, v: MarkerViewState) {
  const shapes = markerShapes(s, v);
  assert.ok(shapes, "oczekiwane serce");
  assert.equal(shapes.length, 1, "serce = jeden wielokat");
  return polygonOf(shapes[0]);
}

test("serce: jeden wypelniony wielokat na warstwie top", () => {
  const p = heart(snap(), view());
  assert.equal(p.type, "polygon");
  assert.equal(p.layer, "top"); // nad pokojami i zasiegiem
  assert.deepEqual(p.paint, { fill: "#ff2a2a" }); // wypelnione, bez obrysu
  assert.equal(p.vertices.length, 48); // 24 wierzcholki
});

test("serce: sylwetka — szerokosc = size, wysokosc ~ 0.894 * size", () => {
  const size = 0.6; // settings.roomSize
  const k = size / W;
  const { vertices: vs } = heart(snap(), view());
  const xs = vs.filter((_, i) => i % 2 === 0);
  const ys = vs.filter((_, i) => i % 2 === 1);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  assert.ok(Math.abs(width - size) < 1e-9, `szerokosc ${width}`);
  assert.ok(Math.abs(height - (H / W) * size) < 0.01 * size, `wysokosc ${height}`);
  assert.ok(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2 - ROOM.x) < 1e-9);
  assert.ok(Math.abs((Math.max(...ys) + Math.min(...ys)) / 2 - ROOM.y) < 1e-9);
  // symetria wzgledem osi pionowej pokoju (tolerancja: sin/cos nie sa
  // bitowo symetryczne dla +-t probkowanych osobno)
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < vs.length; i += 2) pts.push([vs[i], vs[i + 1]]);
  const EPS = 1e-9 * size;
  for (const [x, y] of pts) {
    const has = pts.some(
      ([mx, my]) => Math.abs(mx - (2 * ROOM.x - x)) < EPS && Math.abs(my - y) < EPS,
    );
    assert.ok(has, `brak odbicia dla (${x}, ${y})`);
  }
});

test("serce: sylwetka — dwa luki, wciecie u gory, spiczasty dol", () => {
  const size = 0.6;
  const k = size / W;
  const { vertices: vs } = heart(snap(), view());
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < vs.length; i += 2) pts.push([vs[i], vs[i + 1]]);
  const topY = ROOM.y - LOBE_Y * k;
  const lobes = pts.filter(([, y]) => Math.abs(y - topY) < 1e-9);
  const bottomY = ROOM.y + LOBE_Y * k;
  assert.equal(lobes.length, 2, "dokladnie dwa szczyty lukow");
  assert.ok(Math.abs(Math.abs(lobes[0][0] - ROOM.x) - LOBE_X * k) < 1e-9);
  assert.ok(Math.abs(Math.abs(lobes[1][0] - ROOM.x) - LOBE_X * k) < 1e-9);
  assert.notEqual(Math.sign(lobes[0][0] - ROOM.x), Math.sign(lobes[1][0] - ROOM.x));
  // wciecie: punkt przy osi, wyraznie ponizej szczytow lukow
  // (y mapy rosnie w dol: "nizej" = wiekszy y)
  const notch = pts.some(
    ([x, y]) => Math.abs(x - ROOM.x) < 0.3 * k && y > topY + 3 * k,
  );
  assert.ok(notch, "brak wciecia miedzy lukami");
  // dol: jeden czubek na osi, najnizej na ekranie (maksymalny y)
  const bottoms = pts.filter(([, y]) => Math.abs(y - bottomY) < 1e-9);
  assert.equal(bottoms.length, 1, "dokladnie jeden dolny czubek");
  assert.ok(Math.abs(bottoms[0][0] - ROOM.x) < 1e-9);
});

test("serce: skalowane rozmiarem pokoju", () => {
  const kSmall = 0.6 / W;
  const kBig = 1.2 / W;
  const small = heart(snap(), view({ settings: { roomSize: 0.6 } }));
  const big = heart(snap(), view({ settings: { roomSize: 1.2 } }));
  const xs = (vs: number[]) => vs.filter((_, i) => i % 2 === 0);
  const wSmall = Math.max(...xs(small.vertices)) - Math.min(...xs(small.vertices));
  const wBig = Math.max(...xs(big.vertices)) - Math.min(...xs(big.vertices));
  assert.ok(Math.abs(wSmall - 0.6) < 1e-9);
  assert.ok(Math.abs(wBig - 1.2) < 1e-9);
  assert.ok(Math.abs(wBig / wSmall - kBig / kSmall) < 1e-9);
  // fallback bez settings
  const fb = heart(snap(), view({ settings: undefined }));
  const wFb = Math.max(...xs(fb.vertices)) - Math.min(...xs(fb.vertices));
  assert.ok(Math.abs(wFb - 0.6) < 1e-9);
});

test("serce: kolor prowadzi kierunek, nie poziom — regeneracja zielona nawet na 9/9", () => {
  const p = heart(snap({ level: 9, prediction: RECOVERY }), view());
  assert.deepEqual(p.paint, { fill: "#2ecc40" });
  assert.equal(markerKind(snap({ level: 9, prediction: RECOVERY })), "recovery");
});

test("serce: wzrost daje czerwone na kazdym poziomie 1-8", () => {
  for (const level of [1, 3, 8]) {
    const p = heart(snap({ level, prediction: RISE_MOTION }), view());
    assert.deepEqual(p.paint, { fill: "#ff2a2a" }, `rise-motion level ${level}`);
    assert.equal(markerKind(snap({ level, prediction: RISE_MOTION })), "block");
    const q = heart(snap({ level, prediction: RISE_STATIONARY }), view());
    assert.deepEqual(q.paint, { fill: "#ff2a2a" }, `rise-stationary level ${level}`);
    assert.equal(markerKind(snap({ level, prediction: RISE_STATIONARY })), "block");
  }
});

test("serce: 9/9 bez kierunku = czerwone (czysta blokada)", () => {
  const p = heart(snap({ level: 9, prediction: NONE }), view());
  assert.deepEqual(p.paint, { fill: "#ff2a2a" });
  assert.equal(markerKind(snap({ level: 9, prediction: NONE })), "block");
});

test("serce: faza mrugania wylaczona = brak rysowania", () => {
  assert.equal(markerShapes(snap({ blinkOn: false }), view()), null);
});

test("serce: wylaczone w ustawieniach = brak rysowania", () => {
  assert.equal(markerShapes(snap({ enabled: false }), view()), null);
  assert.equal(markerKind(snap({ enabled: false })), null);
});

test("serce: brak rysowania bez kierunku na poziomach 1-8", () => {
  for (const level of [1, 5, 8]) {
    assert.equal(markerShapes(snap({ level, prediction: NONE }), view()), null);
    assert.equal(markerKind(snap({ level, prediction: NONE })), null);
  }
  // poziom 0 nie regeneruje — brak serca
  assert.equal(markerShapes(snap({ level: 0, prediction: RECOVERY }), view()), null);
  assert.equal(markerShapes(snap({ level: 0, prediction: RISE_MOTION }), view()), null);
});

test("serce: brak pokoju = brak rysowania", () => {
  assert.equal(markerShapes(snap(), view({ currentRoomId: undefined })), null);
  assert.equal(markerShapes(snap(), view({ getRoom: () => null })), null);
});

test("serce: rysowane tylko na wyswietlanym obszarze i poziomie", () => {
  assert.equal(markerShapes(snap(), view({ areaId: 11 })), null);
  assert.equal(markerShapes(snap(), view({ z: 1 })), null);
  assert.equal(
    markerShapes(snap(), view({ getRoom: () => ({ ...ROOM, area: 11 }) })),
    null,
  );
});
