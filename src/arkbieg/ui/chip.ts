import { chipText, chipTone, directionMark, type ChipTone } from "./format.js";
import type { Trend, WorkMode } from "../core/engine.js";
import type { Prediction } from "../core/prediction.js";

export interface ChipState {
  level: number;
  trend: Trend;
  mode: WorkMode;
  prediction: Prediction;
  warningLevel: number;
  hideChipAtRest: boolean;
  /** bieżące tempo kroku (sekundy); null = bez segmentu tempa */
  paceSeconds?: number | null;
}

const TONE_FILL: Record<"ok" | "warn" | "danger", string> = {
  ok: "var(--popup-success-light)",
  warn: "var(--popup-warning-light)",
  danger: "var(--popup-danger-light)",
};

// Wskaźnik w stopce jak natywny wskaźnik zmęczenia klienta: ikona 💤,
// cienki pasek z wypełnieniem proporcjonalnym do poziomu (kolor = pasmo
// stanu), licznik (x/9) i słowna predykcja. Ukryty ton = element
// display:none, bez pustej ramki.
export class ChipView {
  readonly element: HTMLSpanElement;
  private readonly fill: HTMLSpanElement;
  private readonly val: HTMLSpanElement;
  private readonly dir: HTMLSpanElement;
  private lastTone: ChipTone = "ok";

  constructor(onOpen: () => void) {
    this.element = document.createElement("span");
    this.element.className = "chip arkbieg-chip";

    const ico = document.createElement("span");
    ico.className = "chip__ico";
    ico.textContent = "💤";

    // kierunek zmęczenia: strzałki przy zmianie, kropka przy braku
    this.dir = document.createElement("span");
    this.dir.className = "arkbieg-chip__dir";

    // graficzna reprezentacja zmęczenia: tor + wypełnienie = poziom/9
    const bar = document.createElement("span");
    bar.className = "arkbieg-chip__bar";
    bar.style.display = "inline-block";
    bar.style.width = "36px";
    bar.style.height = "4px";
    bar.style.borderRadius = "2px";
    bar.style.background = "var(--popup-border-subtle)";
    bar.style.overflow = "hidden";
    this.fill = document.createElement("span");
    this.fill.className = "arkbieg-chip__fill";
    this.fill.style.display = "block";
    this.fill.style.height = "100%";
    this.fill.style.width = "0%";
    bar.appendChild(this.fill);

    const text = document.createElement("span");
    text.className = "chip__text";
    this.val = document.createElement("span");
    this.val.className = "chip__val";
    this.val.style.color = "var(--popup-text)";
    text.appendChild(this.val);

    this.element.appendChild(ico);
    this.element.appendChild(this.dir);
    this.element.appendChild(bar);
    this.element.appendChild(text);
    this.element.addEventListener("click", onOpen);
  }

  /** true = wskaznik ma byc widoczny w stopce (ton inny niz hidden) */
  get visible(): boolean {
    return this.lastTone !== "hidden";
  }

  update(state: ChipState): void {
    const tone = chipTone(state);
    this.lastTone = tone;
    this.element.classList.remove("chip--warn", "chip--danger");

    if (tone === "hidden") {
      // calkowite ukrycie — bez pustej ramki w stopce
      this.element.style.display = "none";
      this.val.textContent = "";
      this.dir.textContent = "";
      return;
    }
    this.element.style.display = "";

    this.dir.textContent = directionMark(state.trend);
    this.val.textContent = chipText({
      level: state.level,
      prediction: state.prediction,
      paceSeconds: state.paceSeconds ?? null,
    });

    const pct = Math.round((Math.min(9, Math.max(0, state.level)) / 9) * 100);
    this.fill.style.width = `${pct}%`;
    this.fill.style.background = TONE_FILL[tone];

    if (tone === "warn") {
      this.element.classList.add("chip--warn");
    } else if (tone === "danger") {
      this.element.classList.add("chip--danger");
    }
  }
}
