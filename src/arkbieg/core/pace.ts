// Tempo kroku: mediana odstępów między kolejnymi ruchami (zdarzenia
// mapMove) z okna czasowego. Bez wzorców tekstowych — mapMove strzela
// dokładnie raz na wejście na lokację (PositionTracker w kliencie).
const DEFAULT_WINDOW_MS = 45_000;
const DEFAULT_MAX_SAMPLES = 200;
// Powyżej tego czasu od ostatniego ruchu tempo bieżące gaśnie.
const CURRENT_STALE_MS = 15_000;

export interface PaceSample {
  medianSeconds: number;
  samples: number;
}

function medianMs(sortedAsc: readonly number[]): number {
  const n = sortedAsc.length;
  if (n % 2 === 1) return sortedAsc[(n - 1) / 2];
  return (sortedAsc[n / 2 - 1] + sortedAsc[n / 2]) / 2;
}

// Mierzy medianę odstępów między ruchami z okna czasowego.
// Nie zgaduje: brak pary w oknie daje null.
export class PaceTracker {
  private readonly stamps: number[] = [];

  constructor(
    private readonly nowFn: () => number,
    private readonly opts: { windowMs?: number; maxSamples?: number } = {},
  ) {}

  private windowMs(): number {
    return this.opts.windowMs ?? DEFAULT_WINDOW_MS;
  }

  private maxSamples(): number {
    return this.opts.maxSamples ?? DEFAULT_MAX_SAMPLES;
  }

  noteMove(): void {
    this.stamps.push(this.nowFn());
    while (this.stamps.length > this.maxSamples()) this.stamps.shift();
  }

  // Odstęp wchodzi do mediany, gdy jego KONIEC mieści się w oknie
  // (spójne z mediana odstepów ticków w silniku).
  windowStats(): PaceSample | null {
    const now = this.nowFn();
    const win = this.windowMs();
    const gaps: number[] = [];
    for (let i = 1; i < this.stamps.length; i++) {
      const end = this.stamps[i];
      if (now - end > win) continue;
      gaps.push(end - this.stamps[i - 1]);
    }
    if (gaps.length === 0) return null;
    return {
      medianSeconds: medianMs([...gaps].sort((a, b) => a - b)) / 1000,
      samples: gaps.length,
    };
  }

  secondsPerLocation(): number | null {
    return this.windowStats()?.medianSeconds ?? null;
  }

  // Bieżące tempo kroku: średnia z ostatnich 3 odstępów, gdzie najnowszy
  // to odstęp cząstkowy od ostatniego ruchu — rośnie co sekundę, więc
  // zwalnianie i przyspieszanie widać na żywo. Ponad 15 s bez ruchu =
  // koniec tempa (zgodne z końcem trybu ruchu). Bez pełnej pary = null.
  currentSeconds(): number | null {
    const now = this.nowFn();
    const n = this.stamps.length;
    if (n < 2) return null;
    const partial = now - this.stamps[n - 1];
    if (partial > CURRENT_STALE_MS) return null;
    const parts: number[] = [partial];
    for (let i = n - 1; i >= 1 && parts.length < 3; i--) {
      parts.push(this.stamps[i] - this.stamps[i - 1]);
    }
    // Stanie: gdy odstep czastkowy wyraznie przekracza dotychczasowe tempo
    // (> 2x sredniej pelnych odstepow), pokazujemy czysty czas od ostatniego
    // kroku - rosnie 1:1 co sekunde i od razu wiadomo, ze sie stoi. Bieg
    // i plynnie zwalnianie zostaja przy sredniej z 3 odstepow.
    const fullGaps = parts.slice(1);
    if (fullGaps.length > 0) {
      const avgFull = fullGaps.reduce((a, b) => a + b, 0) / fullGaps.length;
      if (partial > 2 * avgFull) return partial / 1000;
    }
    const sum = parts.reduce((a, b) => a + b, 0);
    return sum / parts.length / 1000;
  }

  reset(): void {
    this.stamps.length = 0;
  }
}
