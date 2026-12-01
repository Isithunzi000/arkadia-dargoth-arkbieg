import type { Trend, WorkMode } from "./engine.js";

export interface PredictInput {
  level: number;
  trend: Trend;
  mode: WorkMode;
  levelsPerLoc: number | null;
  secPerLoc: number | null;
  riseSecPerLevel: number | null;
  recoverySecPerLevel: number | null;
}

// Predykcja zawsze do ekstremum: wzrost -> całkowite wycięczenie (9/9),
// spadek -> pełne wypoczęcie (0/9). Czasy to pełny szacunek drogi z
// bieżącego poziomu do ekstremum ze zmierzonych temp — upływ czasu na
// tym samym poziomie nie skraca szacunku (estymata zawiera całą drogę).
export type Prediction =
  | { kind: "rise-motion"; locToBlock: number; secToBlock: number }
  | { kind: "rise-stationary"; secToBlock: number }
  | { kind: "recovery"; secToFull: number | null }
  | { kind: "none" };

// Epsilon chroniący ceil przed błędami zmiennoprzecinkowymi stosunków dziesiętnych.
const EPS = 1e-9;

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
          ? level * input.recoverySecPerLevel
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
    return {
      kind: "rise-motion",
      locToBlock,
      secToBlock: locToBlock * secPerLoc * 1000,
    };
  }

  // bezruch + wzrost
  if (input.riseSecPerLevel === null) return { kind: "none" };
  return {
    kind: "rise-stationary",
    secToBlock: (9 - level) * input.riseSecPerLevel,
  };
}
