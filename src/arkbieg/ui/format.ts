import type { Prediction } from "../core/prediction.js";
import type { Trend, WorkMode } from "../core/engine.js";
import { LEVEL_NAMES } from "../core/levels.js";

// Czyste funkcje tekstowe UI — bez DOM, w pełni testowalne.

export function levelLabel(level: number): string {
  const idx = Math.min(9, Math.max(0, Math.round(level)));
  return `${LEVEL_NAMES[idx]} (${idx}/9)`;
}

export function trendArrow(trend: Trend): string {
  if (trend === "rising") return "▲";
  if (trend === "falling") return "▼";
  return "";
}

// "~40 s", "~2 min", "~15 min" — pesymistycznie w górę, z tyldą.
export function formatDuration(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  if (sec < 90) return `~${sec} s`;
  const min = Math.ceil(sec / 60);
  if (min < 60) return `~${min} min`;
  return `~${Math.ceil(min / 60)} godz`;
}

// Czas zawsze; lokacje wyłącznie w wariancie ruchowym.
export function predictionText(prediction: Prediction): string {
  switch (prediction.kind) {
    case "rise-motion":
      return `za ~${prediction.horizonLoc} lokacji (~${formatDuration(prediction.horizonSec).slice(1)}): ${levelLabel(prediction.horizonLevel)}`;
    case "rise-stationary":
      return `za ${formatDuration(prediction.secToNext)}: ${levelLabel(prediction.nextLevel)}`;
    case "recovery":
      if (prediction.secToFull === null) return "regeneracja";
      return `w pełni wypoczęty za ${formatDuration(prediction.secToFull)}`;
    default:
      return "";
  }
}

export interface ChipTextInput {
  level: number;
  prediction: Prediction;
}

// "(7/9) · za ~12 lokacji (~40 s): wycieńczony (8/9)" — wyłącznie licznik
// i słowna predykcja; nazwę bieżącego poziomu i trend niesie pasek
// oraz karta szczegółów (tooltip).
export function chipText(input: ChipTextInput): string {
  const idx = Math.min(9, Math.max(0, Math.round(input.level)));
  const head = `(${idx}/9)`;
  const tail = predictionText(input.prediction);
  return tail ? `${head} · ${tail}` : head;
}

export type ChipTone = "ok" | "warn" | "danger" | "hidden";

export interface ChipToneInput {
  level: number;
  trend: Trend;
  mode: WorkMode;
  warningLevel: number;
  hideChipAtRest: boolean;
}

// Widoczność kontekstowa i barwa chipu (kropka + obwódka niosą kolor).
export function chipTone(input: ChipToneInput): ChipTone {
  if (
    input.hideChipAtRest &&
    input.mode === "stationary" &&
    input.level <= 2 &&
    input.trend === "stable"
  ) {
    return "hidden";
  }
  if (input.level >= 8) return "danger";
  if (input.level >= input.warningLevel) return "warn";
  return "ok";
}
