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

// Znak kierunku obok wskaźnika: strzałki przy zmianie, kropka przy braku.
export function directionMark(trend: Trend): string {
  if (trend === "rising") return "▲";
  if (trend === "falling") return "▼";
  return "•";
}

// "~40 s", "~2 min", "~15 min" — pesymistycznie w górę, z tyldą.
export function formatDuration(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  if (sec < 90) return `~${sec} s`;
  const min = Math.ceil(sec / 60);
  if (min < 60) return `~${min} min`;
  return `~${Math.ceil(min / 60)} godz`;
}

// Zawsze do ekstremum: wzrost -> całkowite wycięczenie, spadek -> pełne
// wypoczęcie. Czas zawsze; lokacje wyłącznie w wariancie ruchowym.
export function predictionText(prediction: Prediction): string {
  switch (prediction.kind) {
    case "rise-motion":
      return `za ~${prediction.locToBlock} lokacji ${formatDuration(prediction.secToBlock)}: całkowicie wycieńczony`;
    case "rise-stationary":
      return `za ${formatDuration(prediction.secToBlock)}: całkowicie wycieńczony`;
    case "recovery":
      if (prediction.secToFull === null) return "regeneracja";
      return `za ${formatDuration(prediction.secToFull)}: w pełni wypoczęty`;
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
  // Ukrycie wyłącznie przy pełnym wypoczynku w bezruchu — regeneracja
  // to stan bezruchowy i właśnie wtedy wskaźnik ma być widoczny.
  if (
    input.hideChipAtRest &&
    input.mode === "stationary" &&
    input.level <= 0 &&
    input.trend === "stable"
  ) {
    return "hidden";
  }
  if (input.level >= 8) return "danger";
  if (input.level >= input.warningLevel) return "warn";
  return "ok";
}
