import { chipText, chipTone, type ChipTone } from "./format.js";
import type { Trend, WorkMode } from "../core/engine.js";
import type { Prediction } from "../core/prediction.js";

export interface ChipState {
  level: number;
  trend: Trend;
  mode: WorkMode;
  prediction: Prediction;
  warningLevel: number;
  hideChipAtRest: boolean;
}

const TONE_DOT: Record<string, string> = {
  faint: "var(--popup-text-faint)",
  ok: "var(--popup-success-light)",
  warn: "var(--popup-warning-light)",
  danger: "var(--popup-danger-light)",
};

// Wskaźnik w stopce: geometria i klasy chipów klienta, wartość w kolorze
// tekstu popup, stan niesiony kropką i obwódką. Ukryty ton = element
// display:none, bez pustej ramki.
export class ChipView {
  readonly element: HTMLSpanElement;
  private readonly dot: HTMLSpanElement;
  private readonly val: HTMLSpanElement;
  private lastTone: ChipTone = "ok";

  constructor(onOpen: () => void) {
    this.element = document.createElement("span");
    this.element.className = "chip arkbieg-chip";

    const ico = document.createElement("span");
    ico.className = "chip__ico";
    this.dot = document.createElement("span");
    this.dot.className = "arkbieg-chip__dot";
    this.dot.style.display = "inline-block";
    this.dot.style.width = "8px";
    this.dot.style.height = "8px";
    this.dot.style.borderRadius = "50%";
    ico.appendChild(this.dot);

    const text = document.createElement("span");
    text.className = "chip__text";
    this.val = document.createElement("span");
    this.val.className = "chip__val";
    this.val.style.color = "var(--popup-text)";
    text.appendChild(this.val);

    this.element.appendChild(ico);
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
      return;
    }
    this.element.style.display = "";

    this.val.textContent = chipText(state);

    if (tone === "warn") {
      this.element.classList.add("chip--warn");
      this.dot.style.background = TONE_DOT.warn;
    } else if (tone === "danger") {
      this.element.classList.add("chip--danger");
      this.dot.style.background = TONE_DOT.danger;
    } else if (state.trend === "stable") {
      this.dot.style.background = TONE_DOT.faint;
    } else {
      this.dot.style.background = TONE_DOT.ok;
    }
  }
}
