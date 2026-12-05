import type { ArkBiegSettings } from "../settings/defaults.js";
import { RANGES } from "../settings/defaults.js";
import { PLUGIN_VERSION, PLUGIN_BUILD_DATE } from "../meta.js";
import type { EngineStats } from "../core/engine.js";
import { LEVEL_NAMES, trendBand } from "../core/levels.js";
import type { PaceSample } from "../core/pace.js";
export interface WindowCallbacks {
  onSettingsChange(settings: ArkBiegSettings): void;
  onRestoreDefaults(): void;
}

export type SetTooltipFn = (
  element: Element,
  card: { header: string; rows: { label: string; content: string }[] } | null,
) => { update(card: unknown): void; remove(): void };

export type WindowTab = "settings" | "stats";

interface StepRowDef {
  key: "warningLevel" | "restMs";
  label: string;
  min: number;
  max: number;
  step: number;
  // wiersze z allowAuto przyjmują też "auto" (automatyczne dopasowanie)
  allowAuto?: boolean;
  format(v: number | "auto"): string;
  unit: string;
  hint: string;
  tooltip: string;
}

const STEP_ROWS: StepRowDef[] = [
  {
    key: "warningLevel",
    label: "Ostrzegaj od poziomu",
    min: RANGES.warningLevel.min,
    max: RANGES.warningLevel.max,
    step: 1,
    format: (v) => `${v}/9`,
    unit: "",
    hint: "dozwolone: 3–8",
    tooltip:
      "Od tego poziomu wskaźnik w stopce będzie oznaczony na żółto. Aktualny poziom zmęczenia zawsze widać też na znaczniku ZM w stopce klienta.",
  },
  {
    key: "restMs",
    label: "Pomiar zmian w bezruchu",
    min: RANGES.restMs.min,
    max: RANGES.restMs.max,
    step: RANGES.restMs.step,
    allowAuto: true,
    format: (v) => (v === "auto" ? "auto" : `${v / 1000} s`),
    unit: "",
    hint: "dozwolone: automatycznie lub 30–120 s (co 5 s)",
    tooltip:
      'Przez jaki czas plugin mierzy tempo zmian zmęczenia, gdy stoisz w miejscu: narastanie i regenerację. Krócej — szybsza reakcja na zmianę tempa, dłużej — spokojniejszy odczyt. "Automatycznie" — plugin sam dopasowuje długość okna do tego, jak szybko zmienia się zmęczenie.',
  },
];

const CHECK_ROWS: { key: "hideChipAtRest" | "showMapRange" | "showMapMarker"; label: string; tooltip: string }[] = [
  {
    key: "hideChipAtRest",
    label: "Ukrywaj wskaźnik przy 0/9",
    tooltip:
      "Gdy zmęczenie wynosi 0/9 i stoisz w miejscu, wskaźnik w stopce znika. Przy każdym poziomie powyżej zera jest zawsze widoczny.",
  },
  {
    key: "showMapRange",
    label: "Okrąg zasięgu na mapie",
    tooltip:
      "Gdy w biegu zmęczenie rośnie, na mapie rysuje się czerwony okrąg. Pokazuje, jak daleko od pełnego wyczerpania (9/9) jesteś, liczone od zmierzonego tempa. Gdy stoisz albo zmęczenie spada, okrąg znika.",
  },
  {
    key: "showMapMarker",
    label: "Serduszko na mapie",
    tooltip:
      "Na twojej pozycji miga serduszko wielkości pokoju. Czerwone — gdy zmęczenie rośnie albo masz 9/9. Zielone — gdy zmęczenie spada. Gdy nic się nie dzieje, serduszko znika.",
  },
];

function formatClock(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  const mm = String(min).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatSecondsTotal(ms: number): string {
  return `${Math.round(ms / 1000)} s`;
}

// Okno /arkbieg: zakładki Ustawienia | Statystyki, kontrolki popup-klienta,
// wartości krokowe z zaciskaniem, legenda skali na dole.
export class ArkBiegWindow {
  readonly element: HTMLDivElement;
  private current: ArkBiegSettings;
  private tab: WindowTab = "settings";
  private readonly panels: Record<WindowTab, HTMLElement>;
  private readonly tabButtons: { settings: HTMLElement; stats: HTMLElement };
  private readonly stepVals: Map<string, HTMLElement> = new Map();
  private readonly statVals: Map<string, HTMLElement> = new Map();
  private readonly histBars: HTMLElement[] = [];

  constructor(
    settings: ArkBiegSettings,
    private readonly callbacks: WindowCallbacks,
    private readonly setTooltip: SetTooltipFn,
  ) {
    this.current = { ...settings };
    this.element = document.createElement("div");
    this.element.className = "arkbieg-window";
    this.element.style.padding = "10px 12px";
    this.element.style.display = "flex";
    this.element.style.flexDirection = "column";
    this.element.style.gap = "8px";
    this.element.style.minWidth = "460px";

    this.tabButtons = {
      settings: this.buildTabButton("Ustawienia", "settings"),
      stats: this.buildTabButton("Statystyki", "stats"),
    };
    const tabRow = document.createElement("div");
    tabRow.className = "dialog-tabs";
    tabRow.setAttribute("role", "tablist");
    tabRow.appendChild(this.tabButtons.settings);
    tabRow.appendChild(this.tabButtons.stats);
    this.element.appendChild(tabRow);

    this.panels = {
      settings: this.buildSettingsPanel(),
      stats: this.buildStatsPanel(),
    };
    this.element.appendChild(this.panels.settings);
    this.element.appendChild(this.panels.stats);
    this.showTab("settings");
  }

  get currentTab(): WindowTab {
    return this.tab;
  }

  private buildTabButton(label: string, tab: WindowTab): HTMLElement {
    const btn = document.createElement("button");
    btn.className = "popup-btn";
    btn.setAttribute("role", "tab");
    btn.textContent = label;
    btn.addEventListener("click", () => this.showTab(tab));
    return btn;
  }

  showTab(tab: WindowTab): void {
    this.tab = tab;
    for (const [name, panel] of Object.entries(this.panels)) {
      const active = name === tab;
      (panel as HTMLElement).style.display = active ? "" : "none";
    }
    for (const [name, btn] of Object.entries(this.tabButtons)) {
      btn.setAttribute("aria-selected", String(name === tab));
    }
  }

  updateSettings(settings: ArkBiegSettings): void {
    this.current = { ...settings };
    for (const row of STEP_ROWS) {
      const val = this.stepVals.get(row.key);
      if (val) val.textContent = row.format(this.current[row.key]);
    }
  }

  // zmiana z samego okna: stan przechodzi od razu, właściciel dostaje kopię
  private applySettings(next: ArkBiegSettings): void {
    this.updateSettings(next);
    this.callbacks.onSettingsChange({ ...next });
  }

  // --- zakładka ustawień ---

  private buildSettingsPanel(): HTMLElement {
    const panel = document.createElement("div");
    panel.setAttribute("role", "tabpanel");

    for (const row of STEP_ROWS) {
      panel.appendChild(this.buildStepRow(row));
    }
    for (const row of CHECK_ROWS) {
      panel.appendChild(this.buildCheckRow(row));
    }

    const restore = document.createElement("button");
    restore.className = "popup-btn";
    restore.textContent = "Przywróć domyślne";
    restore.addEventListener("click", () => this.callbacks.onRestoreDefaults());
    panel.appendChild(restore);

    panel.appendChild(this.buildWidgetInfo());
    panel.appendChild(this.buildLegend());
    panel.appendChild(this.buildVersionFooter());
    return panel;
  }

  // Stopka wersji na końcu każdej zakładki — jedna konwencja z ArkMailem:
  // mały przygaszony tekst, wersja i data buildu, zawija się bez przycinania.
  private buildVersionFooter(): HTMLElement {
    const footer = document.createElement("div");
    footer.className = "arkbieg-version-footer";
    footer.style.flex = "0 0 auto";
    footer.style.minWidth = "0";
    footer.style.maxWidth = "100%";
    footer.style.overflowWrap = "anywhere";
    footer.style.color = "var(--popup-text-faint)";
    footer.style.fontSize = "calc(11px * var(--window-font-scale, 1))";
    footer.style.lineHeight = "1.3";
    footer.style.textAlign = "right";
    footer.textContent = `v${PLUGIN_VERSION} | ${PLUGIN_BUILD_DATE}`;
    return footer;
  }

  private rowShell(
    label: string,
    tooltip: string,
    kind: "step" | "check",
  ): { row: HTMLElement; labelEl: HTMLElement } {
    const row = document.createElement("div");
    row.className = kind === "step" ? "arkbieg-row arkbieg-row--step" : "arkbieg-row arkbieg-row--check";
    row.style.display = "flex";
    row.style.gap = "4px";
    row.style.padding = "4px 0";

    const labelEl = document.createElement("span");
    labelEl.className = "arkbieg-row__label";
    labelEl.textContent = label;
    this.setTooltip(labelEl, {
      header: "ArkBieg",
      rows: [{ label: label, content: tooltip }],
    });
    if (kind === "step") {
      // etykieta nad kontrolkami — zero rozcigania na szerokosc okna
      row.style.flexDirection = "column";
      row.style.alignItems = "flex-start";
      row.appendChild(labelEl);
    } else {
      // checkbox z etykieta w jednym rzedzie, od lewej
      row.style.flexDirection = "row";
      row.style.alignItems = "center";
    }
    return { row, labelEl };
  }

  private buildStepRow(def: StepRowDef): HTMLElement {
    const { row } = this.rowShell(def.label, def.tooltip, "step");

    const controls = document.createElement("div");
    controls.className = "arkbieg-row__controls";
    controls.style.display = "flex";
    controls.style.alignItems = "center";
    controls.style.gap = "8px";

    const step = document.createElement("span");
    step.className = "arkbieg-step";
    step.style.display = "inline-flex";
    step.style.alignItems = "center";
    step.style.gap = "6px";

    const mkBtn = (dir: "-" | "+", text: string): HTMLButtonElement => {
      const b = document.createElement("button");
      b.className = "popup-btn";
      b.dataset.dir = dir;
      b.textContent = text;
      b.addEventListener("click", () => {
        const cur = this.current[def.key];
        let next: number | "auto";
        if (def.allowAuto && cur === "auto") {
          // z "auto" strzałka wchodzi na skraj zakresu
          next = dir === "+" ? def.min : def.max;
        } else if (def.allowAuto && cur === def.max && dir === "+") {
          next = "auto";
        } else if (def.allowAuto && cur === def.min && dir === "-") {
          next = "auto";
        } else {
          const num = cur as number;
          next = Math.min(def.max, Math.max(def.min, num + (dir === "+" ? def.step : -def.step)));
        }
        this.applySettings({ ...this.current, [def.key]: next });
      });
      return b;
    };

    step.appendChild(mkBtn("-", "◀"));
    const val = document.createElement("span");
    val.className = "arkbieg-step__val";
    val.style.minWidth = "52px";
    val.style.textAlign = "center";
    val.textContent = def.format(this.current[def.key]);
    step.appendChild(val);
    this.stepVals.set(def.key, val);
    step.appendChild(mkBtn("+", "▶"));
    controls.appendChild(step);

    if (def.unit) {
      const unit = document.createElement("span");
      unit.textContent = def.unit;
      controls.appendChild(unit);
    }
    const hint = document.createElement("span");
    hint.className = "arkbieg-row__hint";
    hint.style.color = "var(--popup-text-faint)";
    hint.style.fontSize = "11px";
    hint.textContent = def.hint;
    controls.appendChild(hint);
    row.appendChild(controls);
    return row;
  }

  private buildCheckRow(def: (typeof CHECK_ROWS)[number]): HTMLElement {
    const { row, labelEl } = this.rowShell(def.label, def.tooltip, "check");
    const label = document.createElement("label");
    label.className = "arkbieg-check";
    label.style.display = "inline-flex";
    label.style.alignItems = "center";
    label.style.gap = "6px";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = this.current[def.key];
    input.addEventListener("click", () => {
      this.applySettings({ ...this.current, [def.key]: input.checked });
    });
    label.appendChild(input);
    label.appendChild(labelEl);
    row.appendChild(label);
    return row;
  }

  // Informacja jak wlaczyc okienko widzetu — zamiast nie dzialajacego
  // checkboxa; widocznosc okienka ustawia gracz w menu Widzety klienta.
  private buildWidgetInfo(): HTMLElement {
    const info = document.createElement("div");
    info.className = "arkbieg-widgetinfo";
    info.style.borderTop = "1px solid var(--popup-border-subtle)";
    info.style.paddingTop = "8px";
    info.style.color = "var(--popup-text-subtle)";
    info.style.fontSize = "12px";
    info.textContent =
      "Małe okienko z przebiegiem zmęczenia z ostatnich 10 minut włącza się w kliencie: menu Widżety → Dodaj → ArkBieg. Położenie okienka ustawia się razem z innymi widżetami w ustawieniach klienta.";
    return info;
  }

  private buildLegend(): HTMLElement {
    const legend = document.createElement("div");
    legend.className = "arkbieg-legend";
    legend.style.borderTop = "1px solid var(--popup-border-subtle)";
    legend.style.paddingTop = "8px";
    legend.style.color = "var(--popup-text-subtle)";
    legend.style.fontSize = "12px";

    const title = document.createElement("div");
    title.textContent = "Poziomy zmęczenia — skala gry (0–9):";
    legend.appendChild(title);

    const parts = LEVEL_NAMES.map((name, i) =>
      i === 9 ? `${i} ${name} (blokada ruchu)` : `${i} ${name}`,
    );
    const body = document.createElement("div");
    body.textContent = parts.join(" · ");
    legend.appendChild(body);
    return legend;
  }

  // --- zakładka statystyk ---

  private buildStatsPanel(): HTMLElement {
    const panel = document.createElement("div");
    panel.setAttribute("role", "tabpanel");
    const defs: { key: string; label: string; build(s: EngineStats): string }[] = [
      { key: "session", label: "Czas sesji", build: (s) => formatClock(s.sessionMs) },
      { key: "moves", label: "Pokonane lokacje", build: (s) => `${s.moves}` },
      { key: "motion", label: "Czas w ruchu", build: (s) => formatClock(s.motionMs) },
      { key: "stationary", label: "Czas w bezruchu", build: (s) => formatClock(s.stationaryMs) },
      { key: "levelChanges", label: "Zmiany poziomu", build: (s) => `${s.levelChanges}` },
      { key: "maxLevel", label: "Maksymalny poziom", build: (s) => `${s.maxLevel}/9` },
      { key: "blocks9", label: "Blokady ruchu (9/9)", build: (s) => `${s.blocks9}` },
      { key: "fullRecoveries", label: "Pełne regeneracje", build: (s) => `${s.fullRecoveries}` },
    ];
    for (const d of defs) {
      panel.appendChild(this.buildStatRow(d.label, d.key));
    }

    const histTitle = document.createElement("div");
    histTitle.textContent = "Czas na poziomach (0–9):";
    panel.appendChild(histTitle);
    const hist = document.createElement("div");
    hist.className = "arkbieg-hist";
    hist.style.display = "flex";
    hist.style.gap = "2px";
    hist.style.alignItems = "flex-end";
    hist.style.height = "40px";
    for (let i = 0; i < 10; i++) {
      const bar = document.createElement("div");
      bar.className = "arkbieg-hist__bar";
      bar.style.flex = "1";
      bar.style.height = "0%";
      const band = trendBand(i);
      bar.style.background =
        band === "ok"
          ? "var(--popup-success-light)"
          : band === "warn"
            ? "var(--popup-warning-light)"
            : "var(--popup-danger-light)";
      this.histBars.push(bar);
      hist.appendChild(bar);
    }
    panel.appendChild(hist);

    const paceTitle = document.createElement("div");
    paceTitle.textContent = "Zmierzone tempo kroku:";
    panel.appendChild(paceTitle);
    this.paceList = document.createElement("div");
    this.paceList.className = "arkbieg-pace";
    panel.appendChild(this.paceList);
    panel.appendChild(this.buildVersionFooter());
    return panel;
  }

  private paceList: HTMLElement = document.createElement("div");

  private buildStatRow(label: string, key: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "arkbieg-stat";
    row.style.display = "flex";
    row.style.justifyContent = "space-between";
    row.style.gap = "12px";
    const lab = document.createElement("span");
    lab.textContent = label;
    row.appendChild(lab);
    const val = document.createElement("span");
    val.className = "arkbieg-stat__val";
    val.style.textAlign = "right";
    val.textContent = "—";
    this.statVals.set(key, val);
    row.appendChild(val);
    return row;
  }

  updateStats(stats: EngineStats, pace: PaceSample | null): void {
    const map: Record<string, string> = {
      session: formatClock(stats.sessionMs),
      moves: `${stats.moves}`,
      motion: formatClock(stats.motionMs),
      stationary: formatClock(stats.stationaryMs),
      levelChanges: `${stats.levelChanges}`,
      maxLevel: `${stats.maxLevel}/9`,
      blocks9: `${stats.blocks9}`,
      fullRecoveries: `${stats.fullRecoveries}`,
    };
    for (const [key, val] of Object.entries(map)) {
      const el = this.statVals.get(key);
      if (el) el.textContent = val;
    }

    const total = stats.timeOnLevelMs.reduce((a, b) => a + b, 0);
    stats.timeOnLevelMs.forEach((ms, i) => {
      const bar = this.histBars[i];
      if (!bar) return;
      const pct = total > 0 ? Math.round((ms / total) * 1000) / 10 : 0;
      bar.style.height = `${pct}%`;
      bar.title = `${i}/9 — ${formatSecondsTotal(ms)}`;
    });

    this.paceList.textContent = "";
    if (pace === null) {
      const empty = document.createElement("span");
      empty.style.color = "var(--popup-text-faint)";
      empty.textContent = "brak pomiarów";
      this.paceList.appendChild(empty);
      return;
    }
    const row = document.createElement("div");
    row.className = "arkbieg-stat";
    row.style.display = "flex";
    row.style.justifyContent = "space-between";
    const val = document.createElement("span");
    val.className = "arkbieg-stat__val";
    val.style.textAlign = "right";
    val.textContent = `${pace.medianSeconds} s, pomiarów: ${pace.samples}`;
    row.appendChild(val);
    this.paceList.appendChild(row);
  }
}
