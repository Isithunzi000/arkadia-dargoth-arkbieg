// Zasięg na mapie: czerwony okrąg (obrys przerwanej linii) o promieniu
// przybliżonej liczby lokacji do pełnego wyczerpania (9/9), ograniczonym
// do sensownego maksimum na ekranie. Wyłącznie do odczytu — plugin
// pozostaje pasywny (docs/06).
import type { MapOverlayShape } from "plugin-api";
import type { Prediction } from "../core/prediction.js";

// Minimalny pokój potrzebny do pozycji okręgu — zgodny strukturalnie
// z pokojem zwracanym przez stan renderowania overlaya klienta.
export interface RangeRoom {
  x: number;
  y: number;
  area: number;
  z: number;
}

export interface RangeViewState {
  currentRoomId?: number;
  areaId?: number;
  z?: number;
  getRoom(roomId: number): RangeRoom | null | undefined;
  /** żywe ustawienia renderera mapy klienta (opcjonalne) */
  settings?: { lineWidth?: number };
}

export interface RangeSnapshot {
  /** ustawienie użytkownika: rysowanie zasięgu na mapie */
  enabled: boolean;
  /** żywa predykcja; rysujemy tylko wzrost w ruchu ze zmierzonym tempem */
  prediction: Prediction;
  /** grubość linii mapy (settings renderera) — skalowanie obrysu do mapy */
  lineWidth?: number;
}

const RANGE_COLOR = "#ff2a2a";
// Promien ograniczony: przy bardzo wolnym narastaniu locToBlock liczy
// setki lokacji i okrag zaslanialby caly widok. Powyzej limitu pokazujemy
// okrag o stalym promieniu - kierunek zamiast dokladnej odleglosci.
const RANGE_RADIUS_MAX = 20;
// Wylacznie obrys (przerwana linia): wypelnienie z alfa NIE zadzialalo
// LIVE (2026-12-05) - renderer pokazal caly okrag na czerwono.
const RANGE_DASH = [0.4, 0.25];

// Czysta logika widoczności i geometrii — render overlaya to proste
// przekierowanie tutaj. Null = nic nie rysuj (postój, spadek, brak
// pomiaru, 9/9, inny obszar/poziom mapy, wyłączone w ustawieniach).
export function rangeCircle(
  snapshot: RangeSnapshot,
  state: RangeViewState,
): MapOverlayShape | null {
  if (!snapshot.enabled) return null;
  const prediction = snapshot.prediction;
  if (prediction.kind !== "rise-motion") return null;
  if (!(prediction.locToBlock >= 1)) return null;
  if (state.currentRoomId === undefined) return null;
  const room = state.getRoom(state.currentRoomId);
  if (!room) return null;
  if (room.area !== state.areaId || room.z !== state.z) return null;
  const radius = Math.min(prediction.locToBlock, RANGE_RADIUS_MAX);
  return {
    type: "circle",
    cx: room.x,
    cy: room.y,
    radius,
    paint: {
      stroke: RANGE_COLOR,
      strokeWidth: 2 * (snapshot.lineWidth ?? 1),
      dash: [...RANGE_DASH],
    },
    layer: "overlay",
  };
}

export interface MapOverlayLike {
  addOverlay(
    id: string,
    definition: { render(state: RangeViewState): MapOverlayShape | void },
  ): {
    invalidate(): void;
    remove(): void;
  };
}

// Cienki adapter na api.map klienta: rejestruje overlay raz, każdy
// jego render bierze świeży stan silnika. invalidate() z refresh().
export function createMapRangeOverlay(
  map: MapOverlayLike,
  snapshot: () => RangeSnapshot,
): { invalidate(): void; dispose(): void } {
  const handle = map.addOverlay("arkbieg-range", {
    render: (state) =>
      rangeCircle({ ...snapshot(), lineWidth: state.settings?.lineWidth }, state) ??
      undefined,
  });
  return {
    invalidate: () => handle.invalidate(),
    dispose: () => handle.remove(),
  };
}
