import type { Clock } from "./clock.js";
import { AlphaBetaFilter } from "./levelFilter.js";

export type WorkMode = "motion" | "stationary";
export type Trend = "rising" | "falling" | "stable";

// Ustawienie okna uśredniania: stała liczba milisekund albo "auto".
export type WindowSetting = number | "auto";

// Automatyczne okno: 4 x mediana odstępów między kolejnymi zmianami
// poziomu z ostatnich 120 s, zaciśnięta do [podłoga, 120 s]. Brak pary
// zdarzeń w horyzoncie -> podłoga (zachowanie jak przy braku danych).
const AUTO_LOOKBACK_MS = 120_000;
const AUTO_K = 4;
const AUTO_MAX_MS = 120_000;
// Jedna podłoga dla jedynego okna pomiaru zmian w bezruchu.
const AUTO_REST_FLOOR_MS = 45_000;
// Zapamiętana ostatnia zmierzona stawka (regeneracji lub narastania
// w bezruchu) żyje w RAM co najwyżej tyle ponad ostatni świeży pomiar;
// starsza wygasa do „brak pomiaru" — stawka z poprzedniej fazy gry
// przestaje być wiarygodna.
const RATE_FALLBACK_MAX_AGE_MS = 5 * 60_000;

export interface EngineStats {
  moves: number;
  levelChanges: number;
  maxLevel: number;
  blocks9: number;
  fullRecoveries: number;
  sessionMs: number;
  timeOnLevelMs: number[];
  motionMs: number;
  stationaryMs: number;
}

interface LevelEvent {
  t: number;
  level: number;
  // ruchy, które miały miejsce między poprzednim zdarzeniem a tym
  moves: number;
}

function median(sortedAsc: readonly number[]): number {
  const n = sortedAsc.length;
  if (n % 2 === 1) return sortedAsc[(n - 1) / 2];
  return (sortedAsc[n / 2 - 1] + sortedAsc[n / 2]) / 2;
}

// Rdzeń silnika: czysty, deterministyczny, ze wstrzykiwalnym zegarem.
// Mierzy i wygładza — nie modeluje mechaniki gry.
export class FatigueEngine {
  private readonly clock: Clock;
  private readonly getHistMs: () => number;
  private readonly getRestMs: () => WindowSetting;
  // Zewnętrzne źródło postoju (detektor tempa) — kierunek i tryb
  // reagują na postój od razu, nie po oczekiwaniu na zdarzenie GMCP.
  private readonly standingFn: () => boolean;

  private curLevel = 0;
  private hasLevel = false;
  // Poziom z chwili wejścia w postój — granica uczciwości kierunku:
  // wzrost powyżej niej w trakcie postoju = narastanie, nie regeneracja.
  private standLevel: number | null = null;
  // Chwila wejścia w postój.
  private standStartMs: number | null = null;
  // Wyjście z postoju zakłada wzrost (ruszenie = zmęczenie): kierunek
  // ▲ od razu, zanim filtr dostanie pierwszy impuls GMCP. Założenie
  // żyje tylko bez decydującego pomiaru — pierwszy odczyt GMCP w obie
  // strony je zdejmuje (pomiar wygrywa z założeniem). Sufit 9/9 i dno
  // 0/9 zachowują pierwszeństwo.
  private assumeRisingAfterStand = false;

  get level(): number {
    return this.curLevel;
  }

  private history: LevelEvent[] = [];
  private motionSamples: { levels: number; moves: number }[] = [];
  private filter = new AlphaBetaFilter();

  private levelChanges = 0;
  private maxLevel = 0;
  private blocks9 = 0;
  private fullRecoveries = 0;
  private moves = 0;
  private movesSinceSet = 0;

  private timeOnLevelMs: number[] = new Array(10).fill(0);
  private motionMs = 0;
  private stationaryMs = 0;
  private sessionMs = 0;

  private lastMoveMs: number | null = null;
  // Ostatnia świeża mediana regeneracji i czas jej policzenia — zapas
  // dla pierwszych sekund postoju, gdy okno czasowe jest puste (wznowiony
  // bieg wymazał odstępy). Wyłącznie RAM, zerowane przy zmianie postaci.
  private lastRecoveryMs: number | null = null;
  private lastRecoveryAtMs: number | null = null;
  // Zapamiętana ostatnia zmierzona mediana narastania w bezruchu
  // (walka, zioła) i czas jej policzenia — zapas dla pierwszych
  // sekund postoju po długim biegu, gdy okno czasowe jest puste.
  // Wyłącznie RAM, zerowane przy zmianie postaci.
  private lastRisingMs: number | null = null;
  private lastRisingAtMs: number | null = null;
  private lastTickMs: number;

  constructor(opts: {
    clock: Clock;
    histMs?: number | (() => number);
    // Jedyne okno pomiaru zmian w bezruchu (narastanie i regeneracja).
    restMs?: WindowSetting | (() => WindowSetting);
    standing?: () => boolean;
  }) {
    this.clock = opts.clock;
    const histMs = opts.histMs ?? 20_000;
    const restMs = opts.restMs ?? "auto";
    this.getHistMs = typeof histMs === "function" ? histMs : () => histMs;
    this.getRestMs = typeof restMs === "function" ? restMs : () => restMs;
    this.standingFn = opts.standing ?? (() => false);
    this.lastTickMs = opts.clock.now();
  }

  // Mediana odstępów między kolejnymi zdarzeniami poziomu, liczona po
  // parach, których KONIEC (b.t) mieści się w horyzoncie 120 s. Bez
  // takiej pary -> null.
  private gapMedianMs(now: number): number | null {
    const gaps: number[] = [];
    for (let i = 1; i < this.history.length; i++) {
      if (now - this.history[i].t > AUTO_LOOKBACK_MS) continue;
      gaps.push(this.history[i].t - this.history[i - 1].t);
    }
    if (gaps.length === 0) return null;
    return median([...gaps].sort((x, y) => x - y));
  }

  // Rzeczywista długość okna: liczba bez zmian, "auto" -> 4 x mediana
  // odstępów zaciśnięta do [podłoga, 120 s].
  private effectiveWindowMs(raw: WindowSetting, floorMs: number): number {
    if (raw !== "auto") return raw;
    const gap = this.gapMedianMs(this.clock.now());
    if (gap === null) return floorMs;
    return Math.min(AUTO_MAX_MS, Math.max(floorMs, AUTO_K * gap));
  }

  private effRestMs(): number {
    return this.effectiveWindowMs(this.getRestMs(), AUTO_REST_FLOOR_MS);
  }

  // Akumulacja czasu od ostatniego ticku: histogram poziomów, sesja,
  // rozdział ruch/bezruch według histerezy.
  private settle(): void {
    const now = this.clock.now();
    const dt = now - this.lastTickMs;
    if (dt <= 0) return;
    if (this.hasLevel) this.timeOnLevelMs[this.curLevel] += dt;
    this.sessionMs += dt;
    if (this.lastMoveMs !== null) {
      const motionEnd = Math.min(now, this.lastMoveMs + this.getHistMs());
      const motionPart = Math.max(0, motionEnd - this.lastTickMs);
      this.motionMs += motionPart;
      this.stationaryMs += dt - motionPart;
    } else {
      this.stationaryMs += dt;
    }
    this.lastTickMs = now;
  }

  setLevel(raw: number): void {
    this.settle();
    const lvl = Math.min(9, Math.max(0, Math.round(raw)));
    this.filter.update(lvl, this.clock.now());
    if (!this.hasLevel) {
      this.curLevel = lvl;
      this.hasLevel = true;
      this.maxLevel = lvl;
      this.history.push({ t: this.clock.now(), level: lvl, moves: 0 });
      this.movesSinceSet = 0;
      return;
    }
    if (lvl === this.curLevel) return;
    const prev = this.curLevel;
    this.levelChanges++;
    this.curLevel = lvl;
    if (lvl > this.maxLevel) this.maxLevel = lvl;
    if (lvl === 9) this.blocks9++;
    if (lvl === 0 && prev > 0) this.fullRecoveries++;
    const delta = lvl - prev;
    if (delta > 0 && this.movesSinceSet > 0) {
      this.motionSamples.push({ levels: delta, moves: this.movesSinceSet });
    }
    this.history.push({ t: this.clock.now(), level: lvl, moves: this.movesSinceSet });
    this.movesSinceSet = 0;
    // zdarzenia starsze niż dowolne używane okno nie wpłyną już na
    // wyniki; 120 s to horyzont mediany odstępów dla okna "auto"
    const cutoff = this.clock.now() - Math.max(AUTO_LOOKBACK_MS, this.effRestMs());
    while (this.history.length > 2 && this.history[0].t < cutoff) {
      this.history.shift();
    }
  }

  noteMapMove(): void {
    this.settle();
    this.moves++;
    this.movesSinceSet++;
    this.lastMoveMs = this.clock.now();
  }

  workMode(): WorkMode {
    this.settle();
    if (this.lastMoveMs === null) return "stationary";
    return this.clock.now() - this.lastMoveMs < this.getHistMs() ? "motion" : "stationary";
  }

  // Kierunek. Dno skali zamyka kierunek zawsze (z 0/9 spadek niemożliwy).
  // Postój (z zewnętrznego detektora tempa) przy poziomie 1-9 =
  // regeneracja od razu — nie trzeba czekać na pierwszy spadek GMCP
  // (zmierzone ~10 s/poziom); z 9/9 spadek jest jedynym możliwym
  // kierunkiem, więc sufit nie zamyka go w postoju. Wyjątek uczciwości:
  // gdy od początku postoju poziom UROŚL (narastanie w bezruchu —
  // walka, zioło, choroba), kierunek rośnie — nawet do 9/9 — nie wolno
  // pokazywać spadku wbrew GMCP. Sufit zamyka kierunek wyłącznie w ruchu
  // (wzrost nadal niemożliwy). Wyjście z postoju zeruje filtr:
  // ujemna stawka z fazy regeneracji nie przecieka do fazy biegu.
  // Od 1.0.21 wyjście dodatkowo zakłada wzrost: ruszenie = zmęczenie,
  // więc kierunek ▲ pojawia się od razu — składowe wektora ruchu
  // (średnia poziomów/lokację, tempo kroku z zapisu) i tak przeżywają
  // postój, a zamrożony był wyłącznie kierunek. Założenie trwa do
  // pierwszego decydującego odczytu GMCP, który je prostuje.
  // W ruchu: filtr alfa-beta — łapie prawdziwą zmianę po 1 przejściu
  // i mniej drga niż reguła pierwszy/ostatni z okna czasowego.
  filteredTrend(): Trend {
    this.settle();
    if (!this.hasLevel) return "stable";
    if (this.curLevel <= 0) return "stable";
    if (this.standingFn()) {
      if (this.standLevel === null) {
        this.standLevel = this.curLevel;
        this.standStartMs = this.clock.now();
      }
      if (this.curLevel > this.standLevel) return "rising";
      return "falling";
    }
    if (this.standLevel !== null) {
      // Wyjście z postoju zawsze zeruje stawkę: ujemna stawka z fazy
      // regeneracji nie może wejść do fazy biegu (po krótkim postoju
      // przeciekała i kierunek pokazywał regenerację w biegu). Długość
      // postoju nie ma znaczenia — kierunek w trakcie samego postoju
      // liczy gałąź uczciwości, nie filtr, a responsywny filtr (limit
      // dt) odtwarza kierunek po pierwszym przejściu GMCP.
      this.filter.zeroRate();
      // Ruszenie = zmęczenie: kierunek w górę od razu, zanim filtr
      // dostanie pierwszy impuls GMCP. Założenie zdejmuje wyłącznie
      // decydujący pomiar (niżej) — nigdy nie wygrywa ze spadkiem
      // odczytanym z GMCP.
      this.assumeRisingAfterStand = true;
    }
    this.standLevel = null;
    this.standStartMs = null;
    if (this.curLevel >= 9) return "stable";
    const eps = 1 / 45_000; // wolniej niż 1 poziom na 45 s = stabilny
    const rate = this.filter.ratePerMs();
    if (rate > eps) {
      this.assumeRisingAfterStand = false;
      return "rising";
    }
    if (rate < -eps) {
      this.assumeRisingAfterStand = false;
      return "falling";
    }
    if (this.assumeRisingAfterStand) return "rising";
    return "stable";
  }

  // Zmierzone sekundy na poziom spadku (bezruchowe spadki, okno pomiaru
  // zmian w bezruchu — wspólne z narastaniem).
  recoverySecondsPerLevel(): number | null {
    this.settle();
    const intervals: number[] = [];
    const now = this.clock.now();
    const window = this.effRestMs();
    for (let i = 1; i < this.history.length; i++) {
      const a = this.history[i - 1];
      const b = this.history[i];
      if (now - b.t > window) continue;
      if (b.moves !== 0) continue;
      const drop = a.level - b.level;
      if (drop <= 0) continue;
      intervals.push((b.t - a.t) / drop);
    }
    if (intervals.length === 0) {
      // Okno puste: zapas z ostatniego świeżego pomiaru, dopóki nie
      // wygaśnie; brak zapasu = jawny brak pomiaru, nigdy zgadywana wartość.
      if (
        this.lastRecoveryMs !== null &&
        this.lastRecoveryAtMs !== null &&
        now - this.lastRecoveryAtMs <= RATE_FALLBACK_MAX_AGE_MS
      ) {
        return this.lastRecoveryMs;
      }
      return null;
    }
    const fresh = median([...intervals].sort((x, y) => x - y));
    this.lastRecoveryMs = fresh;
    this.lastRecoveryAtMs = now;
    return fresh;
  }

  // Zmierzone sekundy na poziom wzrostu bez ruchu (okno pomiaru
  // zmian w bezruchu — wspólne z regeneracją).
  risingSecondsPerLevel(): number | null {
    this.settle();
    const intervals: number[] = [];
    const now = this.clock.now();
    for (let i = 1; i < this.history.length; i++) {
      const a = this.history[i - 1];
      const b = this.history[i];
      if (now - b.t > this.effRestMs()) continue;
      if (b.moves !== 0) continue;
      const rise = b.level - a.level;
      if (rise <= 0) continue;
      intervals.push((b.t - a.t) / rise);
    }
    if (intervals.length === 0) {
      // Okno puste: zapas z ostatniego świeżego pomiaru, dopóki nie
      // wygaśnie; brak zapasu = jawny brak pomiaru, nigdy zgadywana wartość.
      if (
        this.lastRisingMs !== null &&
        this.lastRisingAtMs !== null &&
        now - this.lastRisingAtMs <= RATE_FALLBACK_MAX_AGE_MS
      ) {
        return this.lastRisingMs;
      }
      return null;
    }
    const fresh = median([...intervals].sort((x, y) => x - y));
    this.lastRisingMs = fresh;
    this.lastRisingAtMs = now;
    return fresh;
  }

  // Zmierzone poziomy na lokację z ruchów (suma przyrostów / suma ruchów).
  motionLevelsPerLocation(): number | null {
    if (this.motionSamples.length === 0) return null;
    let levels = 0;
    let moves = 0;
    for (const s of this.motionSamples) {
      levels += s.levels;
      moves += s.moves;
    }
    if (moves === 0) return null;
    return levels / moves;
  }

  stats(): EngineStats {
    this.settle();
    return {
      moves: this.moves,
      levelChanges: this.levelChanges,
      maxLevel: this.maxLevel,
      blocks9: this.blocks9,
      fullRecoveries: this.fullRecoveries,
      sessionMs: this.sessionMs,
      timeOnLevelMs: [...this.timeOnLevelMs],
      motionMs: this.motionMs,
      stationaryMs: this.stationaryMs,
    };
  }

  reset(): void {
    this.curLevel = 0;
    this.hasLevel = false;
    this.standLevel = null;
    this.standStartMs = null;
    this.assumeRisingAfterStand = false;
    this.history = [];
    this.motionSamples = [];
    this.levelChanges = 0;
    this.maxLevel = 0;
    this.blocks9 = 0;
    this.fullRecoveries = 0;
    this.moves = 0;
    this.movesSinceSet = 0;
    this.timeOnLevelMs = new Array(10).fill(0);
    this.motionMs = 0;
    this.stationaryMs = 0;
    this.sessionMs = 0;
    this.lastMoveMs = null;
    this.lastTickMs = this.clock.now();
    this.lastRecoveryMs = null;
    this.lastRecoveryAtMs = null;
    this.lastRisingMs = null;
    this.lastRisingAtMs = null;
    this.filter.reset();
  }
}
