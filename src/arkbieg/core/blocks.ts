// Rozliczanie zablokowanych prób ruchu przez gmcp.room.info:
// zdarzenie mapMove to OPTIMISTYCZNA próba ruchu — klient strzela je przy
// wysłaniu komendy, także dla ruchów zablokowanych. Autorytetem jest
// pakiet gmcp.room.info: zmiana lokacji potwierdza dokładnie jeden krok,
// nadmiar oczekujących prób nad jedną zmianą to ruchy bez skutku.
// Backstop: próba bez żadnej odpowiedzi rozliczana po timeoutcie
// (wywoływanym z tyknięcia co 1 s).
export const BLOCK_TIMEOUT_MS = 5000;

// Tożsamość lokacji ze współrzędnych mapy (autorytet GMCP); pakiet bez
// mapy nie daje tożsamości i jest ignorowany przy rozliczaniu.
export function roomKey(info: unknown): string | null {
  if (info === null || typeof info !== "object") return null;
  const map = (info as { map?: unknown }).map;
  if (map === null || typeof map !== "object") return null;
  const m = map as Record<string, unknown>;
  if (typeof m.id === "string" && m.id.length > 0) return `id:${m.id}`;
  if (typeof m.x === "number" && typeof m.y === "number") {
    const z = typeof m.z === "number" ? m.z : 0;
    const d = typeof m.domain === "string" ? m.domain : "";
    return `xyz:${d}:${m.x}:${m.y}:${z}`;
  }
  return null;
}

export class BlockTracker {
  private lastKey: string | null = null;
  private pending = 0;
  private blocked = 0;
  private lastAttemptMs: number | null = null;

  constructor(
    private readonly nowFn: () => number,
    private readonly timeoutMs = BLOCK_TIMEOUT_MS,
  ) {}

  noteMoveAttempt(): void {
    this.pending++;
    this.lastAttemptMs = this.nowFn();
  }

  noteRoomInfo(info: unknown): void {
    const key = roomKey(info);
    if (key === null) return;
    if (this.lastKey === null) {
      // pierwsza znana lokacja — brak punktu odniesienia do rozliczania
      this.lastKey = key;
      this.pending = 0;
      this.lastAttemptMs = null;
      return;
    }
    if (key === this.lastKey) {
      // ta sama lokacja — żadna z oczekujących prób nie doszła do skutku
      this.blocked += this.pending;
    } else {
      // jedna zmiana lokacji potwierdza dokładnie jeden krok
      this.blocked += Math.max(0, this.pending - 1);
    }
    this.lastKey = key;
    this.pending = 0;
    this.lastAttemptMs = null;
  }

  // Rozlicza próby, na które nie przysłała odpowiedź żadna paczka
  // gmcp.room.info (np. blokada bez tekstu). Wywoływany z tyknięcia co 1 s.
  settle(): void {
    if (this.pending === 0 || this.lastAttemptMs === null) return;
    if (this.nowFn() - this.lastAttemptMs < this.timeoutMs) return;
    this.blocked += this.pending;
    this.pending = 0;
    this.lastAttemptMs = null;
  }

  blockedCount(): number {
    return this.blocked;
  }

  reset(): void {
    this.lastKey = null;
    this.pending = 0;
    this.blocked = 0;
    this.lastAttemptMs = null;
  }
}
