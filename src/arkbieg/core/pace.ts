// Tempo kroku: mediana odstępów między kolejnymi ruchami (zdarzenia
// mapMove) z okna czasowego. Bez wzorców tekstowych — mapMove strzela
// dokładnie raz na wejście na lokację (PositionTracker w kliencie).
const DEFAULT_WINDOW_MS = 45_000;
// Limit próbek współpracuje z oknem 45 s; stała wewnętrzna (było
// ustawieniem-widmem bez kontrolki w UI).
const DEFAULT_MAX_SAMPLES = 60;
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
  // Wygładzanie tempa w biegu: EMA (alfa 0.35) z pełnych odstępów;
  // mediana okna zostaje dla statystyk i progu stania (M1).
  private emaMs: number | null = null;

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
    const now = this.nowFn();
    const n = this.stamps.length;
    if (n >= 1) {
      const gap = now - this.stamps[n - 1];
      this.emaMs = this.emaMs === null ? gap : 0.35 * gap + 0.65 * this.emaMs;
    }
    this.stamps.push(now);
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

  // Czy była przynajmniej jedna para ruchów (do pokazywania jawnego
  // stanu "—" zamiast znikającego segmentu tempa).
  hasSamples(): boolean {
    return this.stamps.length >= 2;
  }

  // Jedyne źródło prawdy o postoju (<= 2.5 s od ostatniego kroku).
  // Bez górnej granicy: postój dłuższy niż 15 s to nadal postój, tylko
  // tempo bieżące wygasło. Bez próbek = brak podstaw do oceny.
  isStanding(): boolean {
    const n = this.stamps.length;
    if (n < 2) return false;
    const partial = this.nowFn() - this.stamps[n - 1];
    const win = this.windowStats();
    const thresholdMs =
      win === null
        ? 2_500
        : Math.min(2_500, Math.max(1_200, 2 * win.medianSeconds * 1000));
    return partial > thresholdMs;
  }

  // Bieżące tempo kroku, dwa stany. STANIE: próg z mediana okna 45 s
  // (odporny na wyhamowanie końcówki biegu) zaciśniętą do [1.2 s, 2.5 s]
  // — po przekroczeniu pokazywany jest czysty czas od ostatniego kroku,
  // rosnący 1:1 co sekundę. BIEG: EMA (alfa 0.35) z cząstkowym jako
  // najświeższą próbką — przyspieszanie i zwalnianie widać na żywo,
  // jitter wklejek wygładzony. Ponad 15 s bez ruchu = koniec tempa.
  currentSeconds(): number | null {
    const now = this.nowFn();
    const n = this.stamps.length;
    if (n < 2) return null;
    const partial = now - this.stamps[n - 1];
    if (partial > CURRENT_STALE_MS) return null;
    const win = this.windowStats();
    const thresholdMs =
      win === null
        ? 2_500
        : Math.min(2_500, Math.max(1_200, 2 * win.medianSeconds * 1000));
    if (partial > thresholdMs) return partial / 1000;
    if (this.emaMs === null) return null;
    return (0.35 * partial + 0.65 * this.emaMs) / 1000;
  }

  reset(): void {
    this.stamps.length = 0;
    this.emaMs = null;
  }
}
