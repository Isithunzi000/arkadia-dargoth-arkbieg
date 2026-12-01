// Wartości domyślne i stałe zakresy — zgodne z ustaleniami dokumentacji.
import type { WindowSetting } from "../core/engine.js";

export type AveragingWindow = WindowSetting;

export interface ArkBiegSettings {
  /** próg ostrzeżenia (poziom, od którego chip ostrzega) */
  warningLevel: number;
  /** zasięg predykcji w lokacjach */
  horizonLoc: number;
  /** histereza ruchu: czas po ruchu, zanim tryb wróci na bezruch */
  histMs: number;
  /** okno wygładzania trendu i tempa wzrostu w bezruchu ("auto" = automatyczne) */
  smoothMs: AveragingWindow;
  /** okno pomiaru tempa regeneracji (spadki bez ruchu) ("auto" = automatyczne) */
  recoveryMs: AveragingWindow;
  /** limit próbek tempa kroku w trackerze */
  paceSamples: number;
  /** ukryj chip przy poziomach 0–2 bez ruchu */
  hideChipAtRest: boolean;
}

export const DEFAULT_SETTINGS: ArkBiegSettings = {
  warningLevel: 6,
  horizonLoc: 10,
  histMs: 20_000,
  smoothMs: "auto",
  recoveryMs: "auto",
  paceSamples: 60,
  hideChipAtRest: true,
};

export const RANGES = {
  warningLevel: { min: 3, max: 8 },
  horizonLoc: { min: 1, max: 30 },
  histMs: { min: 5000, max: 60_000, step: 5000 },
  smoothMs: { min: 15_000, max: 120_000, step: 5000 },
  recoveryMs: { min: 30_000, max: 120_000, step: 5000 },
  paceSamples: { min: 10, max: 200 },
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
export function clampSettings(raw: unknown): ArkBiegSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    warningLevel: clampInt(r.warningLevel, DEFAULT_SETTINGS.warningLevel, RANGES.warningLevel.min, RANGES.warningLevel.max),
    horizonLoc: clampInt(r.horizonLoc, DEFAULT_SETTINGS.horizonLoc, RANGES.horizonLoc.min, RANGES.horizonLoc.max),
    histMs: clampInt(r.histMs, DEFAULT_SETTINGS.histMs, RANGES.histMs.min, RANGES.histMs.max),
    smoothMs: clampWindow(r.smoothMs, RANGES.smoothMs.min, RANGES.smoothMs.max),
    recoveryMs: clampWindow(r.recoveryMs, RANGES.recoveryMs.min, RANGES.recoveryMs.max),
    paceSamples: clampInt(r.paceSamples, DEFAULT_SETTINGS.paceSamples, RANGES.paceSamples.min, RANGES.paceSamples.max),
    hideChipAtRest: clampBool(r.hideChipAtRest, DEFAULT_SETTINGS.hideChipAtRest),
  };
}
