import type { Trend, WorkMode } from "./engine.js";

export interface PredictInput {
  level: number;
  trend: Trend;
  mode: WorkMode;
  levelsPerLoc: number | null;
  secPerLoc: number | null;
  riseSecPerLevel: number | null;
  recoverySecPerLevel: number | null;
  // czas od ostatniej zmiany poziomu (ms wg zegara silnika);
  // null = nieznany — wtedy pokazujemy pełny szacunek bez odliczania
  sinceChangeMs: number | null;
}

// Predykcja zawsze do ekstremum: wzrost -> całkowite wycięczenie (9/9),
// spadek -> pełne wypoczęcie (0/9). Czasy to pozostałość od teraz —
// silnik odlicza je od momentu ostatniej zmiany poziomu.
export type Prediction =
  | { kind: "rise-motion"; locToBlock: number; secToBlock: number }
  | { kind: "rise-stationary"; secToBlock: number }
  | { kind: "recovery"; secToFull: number | null }
  | { kind: "none" };

// Epsilon chroniący ceil przed błędami zmiennoprzecinkowymi stosunków dziesiętnych.
const EPS = 1e-9;

// Dolne ograniczenie odliczania: poniżej 1 s pokazujemy "1 s", nie "0 s"
// ani wartości ujemnych — poziom i tak zaraz zaktualizuje tick gry.
const MIN_REMAINING_MS = 1_000;

// Pozostałość od teraz: pełny szacunek minus czas, który już upłynął
// od ostatniej zmiany poziomu. Bez znanego punktu odniesienia — pełny szacunek.
function remaining(totalMs: number, sinceChangeMs: number | null): number {
  if (sinceChangeMs === null) return totalMs;
  return Math.max(MIN_REMAINING_MS, totalMs - sinceChangeMs);
}

// Predykcja wyłącznie ze zmierzonych temp — brak danych daje "none" lub
// jawnie niewiadomą, nigdy zgadywanej wartości.
export function predict(input: PredictInput): Prediction {
  const level = input.level;
  if (level <= 0) return { kind: "none" };

  if (input.trend === "falling") {
    return {
      kind: "recovery",
      secToFull:
        input.recoverySecPerLevel !== null
          ? remaining(level * input.recoverySecPerLevel, input.sinceChangeMs)
          : null,
    };
  }

  if (input.trend !== "rising") return { kind: "none" };

  if (input.mode === "motion") {
    const rate = input.levelsPerLoc;
    const secPerLoc = input.secPerLoc;
    if (rate === null || rate <= 0 || secPerLoc === null) {
      return { kind: "none" };
    }
    const locToBlock = Math.ceil((9 - level) / rate - EPS);
    const totalMs = locToBlock * secPerLoc * 1000;
    return {
      kind: "rise-motion",
      locToBlock,
      secToBlock: remaining(totalMs, input.sinceChangeMs),
    };
  }

  // bezruch + wzrost
  if (input.riseSecPerLevel === null) return { kind: "none" };
  const totalMs = (9 - level) * input.riseSecPerLevel;
  return {
    kind: "rise-stationary",
    secToBlock: remaining(totalMs, input.sinceChangeMs),
  };
}
