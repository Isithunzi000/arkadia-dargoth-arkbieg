import { predict, type Prediction, type PredictInput } from "./prediction.js";

export interface LivePredictInput extends PredictInput {
  /** bieżąca chwila (ms) — z zegara wstrzykiwanego w init() */
  nowMs: number;
}

interface Anchor {
  baseLevel: number;
  atMs: number;
}

// „Żywa” prognoza: poziom modelowany jako dryf w czasie od ostatniego
// zakotwiczenia — każdy nowy odczyt GMCP (inny poziom) albo zmiana
// współczynnika/wariantu zakotwicza od nowa, a upływ czasu przesuwa
// poziom o zmierzone tempo. Odliczanie do ekstremum tyka co sekundę,
// autorytet poziomu pozostaje GMCP (ekstrapolacja, nie nowe źródło).
export class LivePredictor {
  private anchor: Anchor | null = null;
  private sig = "";

  update(input: LivePredictInput): Prediction {
    const rate = driftRatePerMs(input);
    const sig = JSON.stringify([
      input.level,
      input.trend,
      input.mode,
      rate,
      input.levelsPerLoc,
      input.secPerLoc,
    ]);
    if (this.sig !== sig || this.anchor === null) {
      this.anchor = { baseLevel: input.level, atMs: input.nowMs };
      this.sig = sig;
    }
    let level = input.level;
    if (rate !== null) {
      const dir = input.trend === "rising" ? 1 : -1;
      const drifted = this.anchor.baseLevel + dir * (input.nowMs - this.anchor.atMs) * rate;
      level = Math.min(9, Math.max(0, drifted));
    }
    return predict({ ...input, level });
  }

  reset(): void {
    this.anchor = null;
    this.sig = "";
  }
}

// Poziomy na ms w stronę trendu; null = brak zmierzonego tempa.
function driftRatePerMs(input: LivePredictInput): number | null {
  if (input.trend === "rising") {
    if (input.mode === "motion") {
      if (
        input.levelsPerLoc === null ||
        input.levelsPerLoc <= 0 ||
        input.secPerLoc === null ||
        input.secPerLoc <= 0
      ) {
        return null;
      }
      return input.levelsPerLoc / (input.secPerLoc * 1000);
    }
    return input.riseSecPerLevel !== null && input.riseSecPerLevel > 0
      ? 1 / input.riseSecPerLevel
      : null;
  }
  if (input.trend === "falling") {
    return input.recoverySecPerLevel !== null && input.recoverySecPerLevel > 0
      ? 1 / input.recoverySecPerLevel
      : null;
  }
  return null;
}
