// Tempo kroku: mediana odstępów między kolejnymi ruchami (zdarzenia
// mapMove) z okna czasowego. Bez wzorców tekstowych — mapMove strzela
// dokładnie raz na wejście na lokację (PositionTracker w kliencie).
const DEFAULT_WINDOW_MS = 45_000;
const DEFAULT_MAX_SAMPLES = 200;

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

  reset(): void {
    this.stamps.length = 0;
  }
}
