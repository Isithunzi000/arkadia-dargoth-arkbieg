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

// Kolor kierunku i predykcji ze zmiennych motywu klienta — każdy motyw
// Dargotha definiuje te zmienne, więc kontrast zachowany we wszystkich.
// Kształt (strzałka/kropka) niesie ten sam kierunek, kolor to redundancja.
export function trendColor(trend: Trend): string {
  if (trend === "rising") return "var(--popup-danger-light)";
  if (trend === "falling") return "var(--popup-success-light)";
  return "var(--popup-text)";
}

export function predictionColor(prediction: Prediction): string {
  if (prediction.kind === "rise-motion" || prediction.kind === "rise-stationary") {
    return "var(--popup-danger-light)";
  }
  if (prediction.kind === "recovery") return "var(--popup-success-light)";
  return "var(--popup-text)";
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
      if (prediction.secToFull === null) return "regeneracja (brak pomiaru)";
      return `za ${formatDuration(prediction.secToFull)}: w pełni wypoczęty`;
    default:
      return "";
  }
}

// "1,8 s/krok" — przecinek, jedno miejsce po przecinku (UI klienta po
// polsku, więc przecinek jak w całym interfejsie gry).
export function formatPaceSeconds(sec: number): string {
  return `${sec.toFixed(1).replace(".", ",")} s/krok`;
}

export interface ChipTextInput {
  level: number;
  prediction: Prediction;
  /** bieżące tempo kroku (sekundy); null = bez segmentu tempa */
  paceSeconds?: number | null;
  /** czy były ruchy w tej sesji; przy wygasłym tempie pokazuje "—" */
  hasPace?: boolean;
}

// "(7/9) · 1,8 s/krok · za ~12 lokacji (~40 s): wycieńczony (8/9)" —
// licznik, bieżące tempo bez opisu i słowna predykcja; nazwę bieżącego
// poziomu i trend niesie pasek oraz karta szczegółów (tooltip).
export function chipText(input: ChipTextInput): string {
  const idx = Math.min(9, Math.max(0, Math.round(input.level)));
  const head = `(${idx}/9)`;
  const pace =
    input.paceSeconds !== null && input.paceSeconds !== undefined
      ? ` · ${formatPaceSeconds(input.paceSeconds)}`
      : input.hasPace
        ? " · —"
        : "";
  const tail = predictionText(input.prediction);
  return tail ? `${head}${pace} · ${tail}` : head + pace;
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
