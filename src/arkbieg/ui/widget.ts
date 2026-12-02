import type { Trend } from "../core/engine.js";
import type { Prediction } from "../core/prediction.js";
import { trendBand } from "../core/levels.js";
import { directionMark, formatPaceSeconds, levelLabel, predictionText, trendColor, predictionColor } from "./format.js";

export interface HistoryPoint {
  t: number;
  level: number;
}

export interface WidgetState {
  level: number;
  trend: Trend;
  prediction: Prediction;
  history: HistoryPoint[];
  /** bieżące tempo kroku (sekundy); null = jawny brak pomiarów */
  paceSeconds?: number | null;
}

export interface Segment {
  /** koniec segmentu na osi czasu; prawy koniec ostatniego = teraz */
  end: number;
  /** poziom na koniec segmentu (null = brak danych) */
  level: number | null;
}

const TOTAL_MS = 10 * 60 * 1000; // oś czasu: ostatnie 10 minut
const SEGMENT_MS = 10_000;

function bandColor(level: number): string {
  const band = trendBand(level);
  if (band === "ok") return "var(--popup-success-light)";
  if (band === "warn") return "var(--popup-warning-light)";
  return "var(--popup-danger-light)";
}

// Oś czasu podzielona na segmenti ~10 s; poziom w segmencie = poziom
// na jego koniec (spójnie z wygładzaniem trendu). Prawy koniec = teraz.
export function buildSegments(history: HistoryPoint[], now: number): Segment[] {
  const count = Math.round(TOTAL_MS / SEGMENT_MS);
  const out: Segment[] = [];
  const sorted = [...history].sort((a, b) => a.t - b.t);
  let idx = 0;
  for (let i = 0; i < count; i++) {
    const end = now - (count - 1 - i) * SEGMENT_MS;
    const start = end - SEGMENT_MS;
    let level: number | null = null;
    while (idx < sorted.length && sorted[idx].t <= end) {
      level = sorted[idx].level;
      idx++;
    }
    // punkty spoza okna z lewa nie wchodzą
    if (sorted.length > 0 && start < sorted[0].t && level === null) {
      level = null;
    }
    out.push({ end, level });
  }
  return out;
}

function formatTime(t: number): string {
  const d = new Date(t);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

// Widżet z paskiem segmentów czasowych. Widoczność okienka ustawia sam
// gracz w menu Widżety klienta — plugin zawsze rysuje pełną zawartość,
// a klient pokazuje lub chowa płytkę.
export class WidgetView {
  readonly element: HTMLDivElement;
  private readonly head: HTMLDivElement;
  private readonly bar: HTMLDivElement;
  private readonly foot: HTMLDivElement;

  constructor() {
    this.element = document.createElement("div");
    this.element.className = "arkbieg-widget";
    this.element.style.display = "flex";
    this.element.style.flexDirection = "column";
    this.element.style.gap = "4px";
    this.element.style.padding = "6px 8px";

    this.head = document.createElement("div");
    this.head.className = "arkbieg-widget__head";
    this.head.style.color = "var(--popup-text)";
    this.head.style.fontSize = "12px";
    this.element.appendChild(this.head);

    this.bar = document.createElement("div");
    this.bar.className = "arkbieg-widget__bar";
    this.bar.style.display = "flex";
    this.bar.style.gap = "1px";
    this.bar.style.height = "14px";
    this.element.appendChild(this.bar);

    this.foot = document.createElement("div");
    this.foot.className = "arkbieg-widget__foot";
    this.foot.style.color = "var(--popup-text)";
    this.foot.style.fontSize = "12px";
    this.element.appendChild(this.foot);
  }

  update(state: WidgetState, now: number): void {
    // nagłówek w tej samej konwencji co stopka: kierunek, nazwa poziomu
    // i słowna predykcja do ekstremum (stopka ma dodatkowo ikonę i pasek,
    // widżet niesie historię w histogramie)
    const tail = predictionText(state.prediction);
    const head = levelLabel(state.level);
    // kierunek i predykcja kolorowane ze zmiennych motywu; nazwa poziomu
    // neutralna — układ tekstowy bez zmian (textContent identyczny)
    this.head.textContent = "";
    const dir = document.createElement("span");
    dir.className = "arkbieg-widget__dir";
    dir.textContent = directionMark(state.trend);
    dir.style.color = trendColor(state.trend);
    const rest = document.createElement("span");
    rest.textContent = ` ${head}` + (tail ? " · " : "");
    const pred = document.createElement("span");
    pred.className = "arkbieg-widget__pred";
    pred.textContent = tail;
    pred.style.color = predictionColor(state.prediction);
    this.head.appendChild(dir);
    this.head.appendChild(rest);
    this.head.appendChild(pred);

    const pace = state.paceSeconds ?? null;
    this.foot.textContent =
      pace !== null ? `Tempo: ${formatPaceSeconds(pace)}` : "Tempo: brak pomiarów";

    this.bar.textContent = "";
    for (const seg of buildSegments(state.history, now)) {
      const cell = document.createElement("div");
      cell.className = "arkbieg-seg";
      cell.style.flex = "1";
      if (seg.level !== null) {
        cell.style.background = bandColor(seg.level);
        cell.title = `${seg.level}/9 · ${formatTime(seg.end)}`;
      } else {
        // tor bez danych — widoczna struktura, bez koloru skali
        cell.style.background = "var(--popup-text)";
        cell.style.opacity = "0.15";
      }
      this.bar.appendChild(cell);
    }
  }
}
