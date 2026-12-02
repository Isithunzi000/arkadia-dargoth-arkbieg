// Tempo kroku: mediana odstępów między kolejnymi ruchami (zdarzenia
// mapMove) z okna czasowego. Bez wzorców tekstowych — mapMove strzela
// dokładnie raz na wejście na lokację (PositionTracker w kliencie).
const DEFAULT_WINDOW_MS = 45_000;
// Limit próbek współpracuje z oknem 45 s; stała wewnętrzna (było
// ustawieniem-widmem bez kontrolki w UI).
const DEFAULT_MAX_SAMPLES = 60;
// Powyżej tego czasu od ostatniego ruchu tempo bieżące gaśnie.
const CURRENT_STALE_MS = 15_000;
// Ziarnkowanie EMA odstępami powyżej tej granicy wycofane: para
// zdarzeń po zalogowaniu ma odstępy liczone często w minutach
// i dawała fałszywą prędkość przez kilka sekund po relogu.
const FIRST_GAP_MAX_MS = CURRENT_STALE_MS;
// Wyjście z postoju wymaga zmierzonego odstępu poniżej tej części
// progu wejścia — pojedynczy krok przesunięcia w trakcie stania
// (grabienie, czytanie) nie kończy postoju.
const EXIT_RATIO = 0.75;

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
  // Stan postoju klikany zegarem, wychodzony zmierzonym krokiem —
  // patrz isStanding/noteMove.
  private standingState = false;
  // Sesja bez kroków: zegar postoju kotwiczony na starcie sesji
  // (relog bez ruchu = postój wykrywalny od progu).
  private sessionStartMs: number;

  constructor(
    private readonly nowFn: () => number,
    private readonly opts: { windowMs?: number; maxSamples?: number } = {},
  ) {
    this.sessionStartMs = this.nowFn();
  }

  private windowMs(): number {
    return this.opts.windowMs ?? DEFAULT_WINDOW_MS;
  }

  private maxSamples(): number {
    return this.opts.maxSamples ?? DEFAULT_MAX_SAMPLES;
  }

  // Odstępy zakończone w oknie czasowym (surowa lista, bez filtrowania).
  private rawGaps(): number[] {
    const now = this.nowFn();
    const win = this.windowMs();
    const gaps: number[] = [];
    for (let i = 1; i < this.stamps.length; i++) {
      const end = this.stamps[i];
      if (now - end > win) continue;
      gaps.push(end - this.stamps[i - 1]);
    }
    return gaps;
  }

  // Próg postoju: 1.2 s albo 2 x mediana — co dłuższe, bez limitu
  // z góry. Przy równym stąpaniu próg to zawsze 2 x własny krok,
  // więc chód 2-3 s/krok nigdy nie zostaje uznany za postój.
  // Górne cięcie (było 2.5 s) psuło wolne chodzenie i jest usunięte.
  private standingThresholdMs(gaps?: number[]): number {
    const g = gaps ?? this.rawGaps();
    if (g.length === 0) return 2_500;
    const med = medianMs([...g].sort((a, b) => a - b));
    return Math.max(1_200, 2 * med);
  }

  noteMove(): void {
    const now = this.nowFn();
    const n = this.stamps.length;
    if (n >= 1) {
      const gap = now - this.stamps[n - 1];
      const th = this.standingThresholdMs();
      // Ziarnkowanie wyłącznie odstępami w normie biegu: pierwszy
      // odstęp sesji (często para zdarzeń po zalogowaniu) powyżej
      // 15 s zostaje w pieczątkach, ale nie w EMA. Dalsze odstępy
      // powyżej progu (postój) są pomijane.
      if (this.emaMs === null) {
        if (gap <= FIRST_GAP_MAX_MS) this.emaMs = gap;
      } else if (gap <= th) {
        this.emaMs = 0.35 * gap + 0.65 * this.emaMs;
      }
      // Wyjście z postoju wymaga zmierzonego odstępu poniżej
      // 0.75 x progu — warunek pociąga za sobą gap <= th, więc
      // semantyka poza gałęzią EMA jest identyczna jak dotąd.
      if (this.standingState && gap < th * EXIT_RATIO) {
        this.standingState = false;
      }
    }
    this.stamps.push(now);
    while (this.stamps.length > this.maxSamples()) this.stamps.shift();
  }

  // Mediana odstępów z okna dla statystyk i progu. Odstępy-postoje
  // (powyżej 2 x mediany surowej) odpadają z mediany i liczby próbek —
  // bez tego częste zatrzymywanie unosiłoby medianę i luzowałoby próg.
  windowStats(): PaceSample | null {
    const gaps = this.rawGaps();
    if (gaps.length === 0) return null;
    const th = this.standingThresholdMs(gaps);
    const kept = gaps.filter((g) => g <= th);
    const use = kept.length > 0 ? kept : gaps;
    return {
      medianSeconds: medianMs([...use].sort((a, b) => a - b)) / 1000,
      samples: use.length,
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

  // Jedyne źródło prawdy o postoju. Wejście: zegar ponad próg
  // (1.2 s albo 2 x mediana) od ostatniego kroku — a w sesji bez
  // kroków od startu sesji (relog bez ruchu: postój bez wymogu
  // pierwszych pieczątek). Wyjście: dopiero gdy zakończy się odstęp
  // poniżej 0.75 x progu — pojedynczy krok przesunięcia (grabienie,
  // czytanie) nie kończy postoju.
  isStanding(): boolean {
    const n = this.stamps.length;
    const anchor = n >= 1 ? this.stamps[n - 1] : this.sessionStartMs;
    const partial = this.nowFn() - anchor;
    if (!this.standingState && partial > this.standingThresholdMs()) {
      this.standingState = true;
    }
    return this.standingState;
  }

  // Bieżące tempo kroku. BIEG: EMA (alfa 0.35) z cząstkowym jako
  // najświeższą próbką — przyspieszanie i zwalnianie widać na żywo,
  // jitter wklejek wygładzony. POSTÓJ: brak tempa (null) od momentu
  // wykrycia — postój nie ma „tempa na krok". Ponad 15 s bez ruchu
  // = koniec tempa (gałąź zabezpieczająca; ze stanem postoju
  // niedosiężna, bo wejście następuje wcześniej).
  currentSeconds(): number | null {
    const now = this.nowFn();
    const n = this.stamps.length;
    if (n < 2) return null;
    const partial = now - this.stamps[n - 1];
    if (partial > CURRENT_STALE_MS) return null;
    if (this.isStanding()) return null;
    if (this.emaMs === null) return null;
    return (0.35 * partial + 0.65 * this.emaMs) / 1000;
  }

  reset(): void {
    this.stamps.length = 0;
    this.emaMs = null;
    this.standingState = false;
    this.sessionStartMs = this.nowFn();
  }
}
