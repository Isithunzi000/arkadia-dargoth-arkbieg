// Wartości domyślne i stałe zakresy — zgodne z ustaleniami dokumentacji.
import type { WindowSetting } from "../core/engine.js";

export type AveragingWindow = WindowSetting;

export interface ArkBiegSettings {
  /** próg ostrzeżenia (poziom, od którego chip ostrzega) */
  warningLevel: number;
  /** okno pomiaru zmian w bezruchu: narastanie i regeneracja ("auto" = automatyczne) */
  restMs: AveragingWindow;
  /** ukryj chip na poziomie 0 (w pełni wypoczęty) */
  hideChipAtRest: boolean;
  /** rysuj na mapie półprzezroczysty okrąg zasięgu do pełnego wyczerpania */
  showMapRange: boolean;
  /** rysuj na mapie serce: czerwone przy pełnym wyczerpaniu, zielone w regeneracji */
  showMapMarker: boolean;
}

export const DEFAULT_SETTINGS: ArkBiegSettings = {
  warningLevel: 6,
  restMs: "auto",
  hideChipAtRest: true,
  showMapRange: true,
  showMapMarker: true,
};

export const RANGES = {
  warningLevel: { min: 3, max: 8 },
  restMs: { min: 30_000, max: 120_000, step: 5000 },
} as const;

function clampInt(raw: unknown, def: number, min: number, max: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return def;
  return Math.min(max, Math.max(min, Math.round(raw)));
}

// Okno uśredniania: "auto" przechodzi bez zmian, brak lub śmieć -> "auto",
// liczba zaciskana do zakresu. Domyślna wartość to zawsze "auto".
function clampWindow(raw: unknown, min: number, max: number): AveragingWindow {
  if (raw === "auto") return "auto";
  if (typeof raw !== "number" || !Number.isFinite(raw)) return "auto";
  return Math.min(max, Math.max(min, Math.round(raw)));
}

function clampBool(raw: unknown, def: boolean): boolean {
  return typeof raw === "boolean" ? raw : def;
}

// Zaciska każde pole do zakresu; brak lub niepoprawna wartość -> domyślna.
// Klucze ze starego zapisu (histMs, smoothMs, recoveryMs, paceSamples)
// są ignorowane — stałe wewnętrzne nie wracają jako ustawienia.
export function clampSettings(raw: unknown): ArkBiegSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    warningLevel: clampInt(r.warningLevel, DEFAULT_SETTINGS.warningLevel, RANGES.warningLevel.min, RANGES.warningLevel.max),
    restMs: clampWindow(r.restMs, RANGES.restMs.min, RANGES.restMs.max),
    hideChipAtRest: clampBool(r.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest),
    showMapRange: clampBool(r.showMapRange, DEFAULT_SETTINGS.showMapRange),
    showMapMarker: clampBool(r.showMapMarker, DEFAULT_SETTINGS.showMapMarker),
  };
}
