// Tempa ruchu zgodne z mechaniką gry (lista z klienta + "razno").
export const GAME_PACES = [
  "niespiesznie",
  "marszem",
  "truchtem",
  "biegiem",
  "szybkim biegiem",
  "razno",
] as const;

export type GamePace = (typeof GAME_PACES)[number];

// Komunikat ruchu kończy się kropką bezpośrednio po kierunku.
// Zablokowane ruchy ("..., lecz ...") i ruch bez kropki są odrzucane.
const MOVE_LINE_RE =
  /^Ruszasz (szybkim biegiem|niespiesznie|marszem|truchtem|biegiem|razno) na [a-z]+\.$/;

export function parsePaceFromLine(line: string): GamePace | null {
  const m = MOVE_LINE_RE.exec(line);
  if (!m) return null;
  return m[1] as GamePace;
}

function medianMs(sortedAsc: readonly number[]): number {
  const n = sortedAsc.length;
  if (n % 2 === 1) return sortedAsc[(n - 1) / 2];
  return (sortedAsc[n / 2 - 1] + sortedAsc[n / 2]) / 2;
}

// Mierzy medianę odstępów między ruchami per tempo gry.
// Nie zgaduje: brak próbek daje null.
export class PaceTracker {
  private current: GamePace | null = null;
  private lastMoveMs: number | null = null;
  private readonly samples = new Map<GamePace, number[]>();

  constructor(
    private readonly nowFn: () => number,
    private readonly maxSamples = 60,
  ) {}

  setGamePace(pace: GamePace): void {
    this.current = pace;
    // Punkt odniesienia dla pierwszego odstępu — od chwili zadania tempa.
    this.lastMoveMs = this.nowFn();
  }

  noteMove(): void {
    const t = this.nowFn();
    if (this.current !== null && this.lastMoveMs !== null) {
      const arr = this.samples.get(this.current) ?? [];
      arr.push(t - this.lastMoveMs);
      while (arr.length > this.maxSamples) arr.shift();
      this.samples.set(this.current, arr);
    }
    this.lastMoveMs = t;
  }

  secondsPerLocation(): number | null {
    if (this.current === null) return null;
    const arr = this.samples.get(this.current);
    if (!arr || arr.length === 0) return null;
    return medianMs([...arr].sort((a, b) => a - b)) / 1000;
  }

  paceStats(): { pace: GamePace; medianSeconds: number; samples: number }[] {
    const out: { pace: GamePace; medianSeconds: number; samples: number }[] = [];
    for (const [pace, arr] of this.samples) {
      if (arr.length === 0) continue;
      out.push({
        pace,
        medianSeconds: medianMs([...arr].sort((a, b) => a - b)) / 1000,
        samples: arr.length,
      });
    }
    return out;
  }

  reset(): void {
    this.current = null;
    this.lastMoveMs = null;
    this.samples.clear();
  }
}
