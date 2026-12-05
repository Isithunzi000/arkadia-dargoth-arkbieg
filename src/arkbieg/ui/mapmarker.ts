import type { Prediction } from "../core/prediction.js";
import type { MapOverlayShape } from "plugin-api";

// Serce na mapie: migajaca, wypelniona ikona na pozycji postaci.
// Kolor prowadzi KIERUNEK, nie poziom: regeneracja = zielone (nawet na
// 9/9), wzrost = czerwone na kazdym poziomie, 9/9 bez kierunku = czerwone
// (czysta blokada). Sylwetka = jeden wielokat z krzywej parametrycznej
// serca (24 punkty) — rozpoznawalna w kazdej skali, bez sklejania okregow.

export interface MarkerRoom {
  x: number;
  y: number;
  area: number;
  z: number;
}

export interface MarkerViewState {
  currentRoomId?: number;
  areaId?: number;
  z?: number;
  getRoom(roomId: number): MarkerRoom | null | undefined;
  settings?: { roomSize?: number };
}

export interface MarkerSnapshot {
  enabled: boolean;
  level: number;
  prediction: Prediction;
  blinkOn: boolean;
}

export type MarkerKind = "block" | "recovery";

const BLOCK_COLOR = "#ff2a2a";
const RECOVERY_COLOR = "#2ecc40";
const ROOM_SIZE_FALLBACK = 0.6;
const BLINK_MS = 750;
const HEART_POINTS = 24;

export function markerKind(
  snapshot: Pick<MarkerSnapshot, "enabled" | "level" | "prediction">,
): MarkerKind | null {
  if (!snapshot.enabled) return null;
  if (snapshot.level <= 0) return null;
  if (snapshot.prediction.kind === "recovery") return "recovery";
  if (snapshot.prediction.kind === "rise-motion") return "block";
  if (snapshot.prediction.kind === "rise-stationary") return "block";
  if (snapshot.level >= 9) return "block";
  return null;
}

// Krzywa parametryczna serca, jednostki takie ze szerokosc = 32.
// Wierzcholki wycentrowane w (cx, cy); y mapy rosnie w dol, wiec krzywa
// jest odbita pionowo (luki u gory, czubek u dolu).
function heartVertices(cx: number, cy: number, size: number): number[] {
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < HEART_POINTS; i++) {
    const t = (2 * Math.PI * i) / HEART_POINTS;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y =
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    raw.push([x, y]);
  }
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of raw) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const midY = (minY + maxY) / 2;
  const k = size / 32;
  const out: number[] = [];
  for (const [x, y] of raw) {
    out.push(cx + x * k, cy - (y - midY) * k);
  }
  return out;
}

export function markerShapes(
  snapshot: MarkerSnapshot,
  state: MarkerViewState,
): MapOverlayShape[] | null {
  const kind = markerKind(snapshot);
  if (!kind || !snapshot.blinkOn) return null;
  if (state.currentRoomId === undefined) return null;
  const room = state.getRoom(state.currentRoomId);
  if (!room) return null;
  if (room.area !== state.areaId || room.z !== state.z) return null;
  const size = state.settings?.roomSize ?? ROOM_SIZE_FALLBACK;
  const color = kind === "block" ? BLOCK_COLOR : RECOVERY_COLOR;
  return [
    {
      type: "polygon",
      vertices: heartVertices(room.x, room.y, size),
      paint: { fill: color },
      layer: "top",
    },
  ];
}

interface MapLike {
  addOverlay(
    id: string,
    handler: { render(state: MarkerViewState): MapOverlayShape[] | undefined },
  ): { invalidate(): void; remove(): void };
}

// Miganie: wlasny interwal pluginu; niewaznia overlay TYLKO gdy serce
// aktywne (markerKind != null), wiec w bezczynnosci mapy zero kosztu.
export function createMapMarkerOverlay(
  map: MapLike,
  snapshot: () => Omit<MarkerSnapshot, "blinkOn">,
): { invalidate(): void; dispose(): void } {
  let blinkOn = true;
  const handle = map.addOverlay("arkbieg-marker", {
    render: (state) => markerShapes({ ...snapshot(), blinkOn }, state) ?? undefined,
  });
  const timer = setInterval(() => {
    if (markerKind(snapshot()) === null) return;
    blinkOn = !blinkOn;
    handle.invalidate();
  }, BLINK_MS);
  (timer as unknown as { unref?: () => void }).unref?.();
  return {
    invalidate: () => handle.invalidate(),
    dispose: () => {
      clearInterval(timer);
      handle.remove();
    },
  };
}
