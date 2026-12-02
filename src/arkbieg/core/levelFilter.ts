// Filtr alfa-beta (prosta wersja Kalmana): stan = (poziom, szybkość).
// Korekta przy każdym odczycie GMCP, dryf między zdarzeniami. Karmi
// kierunek w UI i sygnaturę prognozy — reakcja po 1 przejściu zamiast
// wypełniania okna, mniejsze drgania niż reguła pierwszy/ostatni.

export class AlphaBetaFilter {
  private lvl: number | null = null;
  private rate = 0;
  private lastMs: number | null = null;

  constructor(
    private readonly alpha = 0.8,
    private readonly beta = 0.4,
  ) {}

  update(measured: number, nowMs: number): void {
    const m = Math.min(9, Math.max(0, Math.round(measured)));
    if (this.lvl === null || this.lastMs === null) {
      this.lvl = m;
      this.lastMs = nowMs;
      this.rate = 0;
      return;
    }
    const dt = nowMs - this.lastMs;
    if (dt <= 0) {
      this.lvl = m;
      return;
    }
    const pred = this.lvl + this.rate * dt;
    const innov = m - pred;
    this.lvl = Math.min(9, Math.max(0, pred + this.alpha * innov));
    this.rate += (this.beta * innov) / dt;
    this.lastMs = nowMs;
  }

  level(): number | null {
    return this.lvl;
  }

  ratePerMs(): number {
    return this.lvl === null ? 0 : this.rate;
  }

  // Zerowanie szybkości bez kasowania stanu: po długim postoju stara
  // stawka z fazy regeneracji nie wchodzi do fazy biegu, a kierunek
  // nadal łapie prawdziwą zmianę po 1 przejściu GMCP.
  zeroRate(): void {
    this.rate = 0;
  }

  reset(): void {
    this.lvl = null;
    this.rate = 0;
    this.lastMs = null;
  }
}
