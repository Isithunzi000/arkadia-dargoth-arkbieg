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

export type Prediction =
  | {
      kind: "rise-motion";
      horizonLevel: number;
      horizonLoc: number;
      horizonSec: number;
      locToBlock: number;
      secToBlock: number;
    }
  | { kind: "rise-stationary"; nextLevel: number; secToNext: number }
  | { kind: "recovery"; secToFull: number | null }
  | { kind: "none" };

// Epsilon chroniący ceil przed błędami zmiennoprzecinkowymi stosunków dziesiętnych.
const EPS = 1e-9;

// Predykcja wyłącznie ze zmierzonych temp — brak danych daje "none" lub
// jawnie niewiadomą, nigdy zgadywanej wartości.
export function predict(input: PredictInput, opts: { horizonLoc: number }): Prediction {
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
    const change = Math.floor(rate * opts.horizonLoc + EPS);
    let horizonLevel = Math.min(9, level + change);
    let horizonLoc = opts.horizonLoc;
    if (horizonLevel <= level) {
      // żadna zmiana w zasięgu — horyzont to najbliższa zmiana poziomu
      horizonLevel = level + 1;
      horizonLoc = Math.max(1, Math.ceil(1 / rate - EPS));
    }
    const locToBlock = Math.ceil((9 - level) / rate - EPS);
    return {
      kind: "rise-motion",
      horizonLevel,
      horizonLoc,
      horizonSec: horizonLoc * secPerLoc * 1000,
      locToBlock,
      secToBlock: locToBlock * secPerLoc * 1000,
    };
  }

  // bezruch + wzrost
  if (input.riseSecPerLevel === null) return { kind: "none" };
  return {
    kind: "rise-stationary",
    nextLevel: level + 1,
    secToNext: input.riseSecPerLevel,
  };
}
