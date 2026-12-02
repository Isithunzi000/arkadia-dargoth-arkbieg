// Filtr alfa-beta (prosta wersja Kalmana): stan = (poziom, szybkość).
// Korekta przy każdym odczycie GMCP, dryf między zdarzeniami. Karmi
// kierunek w UI i sygnaturę prognozy — reakcja po 1 przejściu zamiast
// wypełniania okna, mniejsze drgania niż reguła pierwszy/ostatni.

export class AlphaBetaFilter {
  // Górna granica dt korekty. Zdarzenia GMCP w biegu przychodzą niemal
  // wyłącznie przy zmianach poziomu, więc surowy dt między odczytami
  // równa się całemu odstępowi między wzrostami (30-60 s) i rozcieńcza
  // impuls stawki (0.4/dt) poniżej progu kierunku — po wznowieniu biegu
  // kierunek pojawiał się dopiero po kilku wzrostach albo wcale, a przy
  // tempie wolniejszym niż 1 poziom/45 s nie pojawiał się nigdy. Stara
  // przerwa nie mierzy bieżącego tempa: korekta liczy ją jak zdarzenie
  // co najwyżej DT_CAP_MS temu. Zerowy dt (burst zdarzeń w tej samej
  // milisekundzie) liczy się jak pełne DT_CAP_MS — impuls przejścia
  // nie ginie.
  private static readonly DT_CAP_MS = 10_000;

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
    const effDt =
      dt <= 0 ? AlphaBetaFilter.DT_CAP_MS : Math.min(dt, AlphaBetaFilter.DT_CAP_MS);
    const pred = this.lvl + this.rate * effDt;
    const innov = m - pred;
    this.lvl = Math.min(9, Math.max(0, pred + this.alpha * innov));
    this.rate += (this.beta * innov) / effDt;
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
