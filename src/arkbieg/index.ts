import type { PluginApi, PluginInfo } from "plugin-api";
import {
  PLUGIN_VERSION,
  PLUGIN_NAME,
  PLUGIN_AUTHOR,
  PLUGIN_DESCRIPTION,
} from "./meta.js";
import type { Clock } from "./core/clock.js";
import { systemClock } from "./core/clock.js";
import { FatigueEngine } from "./core/engine.js";
import { PaceTracker } from "./core/pace.js";
import { predict, type Prediction } from "./core/prediction.js";
import { LivePredictor } from "./core/livePrediction.js";
import { createGmcpCharStateAdapter } from "./adapters/gmcpCharState.js";
import { createMapMoveAdapter } from "./adapters/mapMove.js";
import { createTextSignalsAdapter, type TextTriggers } from "./adapters/textSignals.js";
import { createCharacterAdapter } from "./adapters/character.js";
import { SettingsStore } from "./settings/store.js";
import type { ArkBiegSettings } from "./settings/defaults.js";
import { ChipView } from "./ui/chip.js";
import { buildTooltip } from "./ui/tooltip.js";
import { ArkBiegWindow, type SetTooltipFn } from "./ui/window.js";
import { WidgetView, type HistoryPoint } from "./ui/widget.js";
import { createMapRangeOverlay } from "./ui/maprange.js";
import { createMapMarkerOverlay } from "./ui/mapmarker.js";

/**
 * Stały identyfikator pluginu — dane i okna zapisywane pod nim,
 * nie pod adresem. Nie zmieniać między wersjami.
 */
export const stableId = "arkbieg";

// Wstrzyknięcie zegara wyłącznie na potrzeby testów; klient zawsze
// dostaje domyślny zegar systemowy.
export interface InitDeps {
  clock?: Clock;
}

const HISTORY_SPAN_MS = 10 * 60 * 1000; // widżet: ostatnie 10 minut
const PACE_SAVE_INTERVAL_MS = 60_000;

let cleanup: (() => void) | null = null;

export async function init(api: PluginApi, deps: InitDeps = {}): Promise<PluginInfo> {
  const clock = deps.clock ?? systemClock;
  const store = new SettingsStore(api.storage.character);
  let settings = store.load();

  const tracker = new PaceTracker(() => clock.now());
  const engine = new FatigueEngine({
    clock,
    restMs: () => settings.restMs,
    standing: () => tracker.isStanding(),
  });
  const livePredict = new LivePredictor();
  let savedPace = store.loadPace();
  let lastPaceSaveMs = clock.now();
  const history: HistoryPoint[] = [];
  let destroyed = false;

  // --- UI ---
  // Klient moze klonowac przekazana zawartosc przy kazdym setContent,
  // wiec podpowiedzi i klik mocujemy na elemencie z uchwytu klienta
  // (nasluch na kontenerze klienta przezyje przerysowania).
  const openWindow = () => {
    void popupHandle?.open();
  };
  // gdy klient daje wlasny element (kontener), klik obsluguje delegacja
  // na nim; starszy klient bez elementu — klik prosto na chipie
  let footerDelegatesClicks = false;
  const chip = new ChipView(() => {
    if (!footerDelegatesClicks) openWindow();
  });
  const footerHandle = api.ui.registerFooterComponent("arkbieg", chip.element, "end");
  if (footerHandle?.element) {
    footerDelegatesClicks = true;
    footerHandle.element.addEventListener("click", openWindow);
  }
  // starsze wersje klienta moga zwracac undefined zamiast handle
  const chipTip = (api.ui.setTooltip(footerHandle?.element ?? chip.element, buildTooltip({
    level: engine.level,
    trend: engine.filteredTrend(),
    prediction: computePrediction(),
  })) ?? null) as {
    update(card: unknown): void;
    remove(): void;
  } | null;

  const widget = new WidgetView();
  const widgetHandle = api.ui.registerWidget("arkbieg", widget.element, { label: "ArkBieg" });
  const widgetTip = (api.ui.setTooltip(widgetHandle?.element ?? widget.element, {
    header: "ArkBieg",
    rows: [{ label: "Zawartość", content: "przebieg zmęczenia z ostatnich 10 minut" }],
    click: "otwórz okno ArkBieg",
  }) ?? null) as {
    update(card: unknown): void;
    remove(): void;
  } | null;
  if (widgetHandle?.element) {
    widgetHandle.element.addEventListener("click", openWindow);
  }

  const windowView = new ArkBiegWindow(
    settings,
    {
      onSettingsChange: (next) => {
        settings = next;
        store.save(next);
        windowView.updateSettings(next);
        refresh();
      },
      onRestoreDefaults: () => {
        settings = store.restoreDefaults();
        windowView.updateSettings(settings);
        refresh();
      },
    },
    api.ui.setTooltip.bind(api.ui) as SetTooltipFn,
  );

  let popupHandle: { open(): Promise<void>; close(): void } | null = null;

  // Zasięg na mapie: overlay rejestrowany raz; render bierze ostatnią
  // predykcję z refresh() (świeżoną co sekundę), żeby żywa prognoza
  // nie była ponownie zakotwiczana przez każde przerysowanie mapy.
  // Starsze klienty bez api.map: plugin działa dalej, bez rysowania.
  let lastPrediction: Prediction | null = null;
  const mapRange =
    api.map && typeof api.map.addOverlay === "function"
      ? createMapRangeOverlay(api.map, () => ({
          enabled: settings.showMapRange,
          prediction: lastPrediction ?? { kind: "none" },
        }))
      : null;
  // Serce na mapie: ten sam wzorzec co zasięg — overlay rejestrowany raz,
  // render z ostatniej predykcji i poziomu; mruganie prowadzi własny timer
  // adaptera (przerysowuje tylko gdy serce jest aktywne).
  const mapMarker =
    api.map && typeof api.map.addOverlay === "function"
      ? createMapMarkerOverlay(api.map, () => ({
          enabled: settings.showMapMarker,
          level: engine.level,
          prediction: lastPrediction ?? { kind: "none" },
        }))
      : null;

  // Tryb widoczny w UI z detektora postoju (<= 2.5 s od ostatniego
  // kroku), nie z histerezy ruchu; bez próbek ruchu = bezruch (świeża
  // sesja). Jedna definicja postoju dla kierunku, predykcji i chipu.
  function uiMode(): "motion" | "stationary" {
    if (!tracker.hasSamples()) return "stationary";
    return tracker.isStanding() ? "stationary" : "motion";
  }

  function computePrediction(): Prediction {
    // żywa prognoza: zakotwiczona w czasie, odlicza co sekundę; każdy
    // nowy odczyt GMCP albo zmiana współczynnika zakotwicza od nowa
    return livePredict.update({
      level: engine.level,
      trend: engine.filteredTrend(),
      mode: uiMode(),
      levelsPerLoc: engine.motionLevelsPerLocation(),
      secPerLoc: tracker.secondsPerLocation() ?? savedPace?.medianSeconds ?? null,
      riseSecPerLevel: engine.risingSecondsPerLevel(),
      recoverySecPerLevel: engine.recoverySecondsPerLevel(),
      nowMs: clock.now(),
    });
  }

  function trimHistory(): void {
    const cutoff = clock.now() - HISTORY_SPAN_MS;
    while (history.length > 0 && history[0].t < cutoff) history.shift();
  }

  function maybeSavePace(force = false): void {
    const now = clock.now();
    if (!force && now - lastPaceSaveMs < PACE_SAVE_INTERVAL_MS) return;
    const sample = tracker.windowStats();
    if (sample === null) return;
    lastPaceSaveMs = now;
    store.savePace(sample);
    savedPace = sample; // zapas predykcji od razu z świeżego pomiaru
  }

  function refresh(): void {
    if (destroyed) return;
    const prediction = computePrediction();
    lastPrediction = prediction;
    chip.update({
      level: engine.level,
      trend: engine.filteredTrend(),
      mode: uiMode(),
      prediction,
      warningLevel: settings.warningLevel,
      hideChipAtRest: settings.hideChipAtRest,
      paceSeconds: tracker.currentSeconds(),
      hasPace: tracker.hasSamples(),
    });
    // Klient renderuje zawartosc stopki i widzetu z chwili rejestracji;
    // kazda pozniejsza zmiana musi isc przez uchwyt (setContent/setVisible),
    // inaczej powierzchnie zostaja puste mimo dzialajacego silnika.
    footerHandle?.setContent?.(chip.element);
    footerHandle?.setVisible?.(chip.visible);
    widget.update(
      {
        level: engine.level,
        trend: engine.filteredTrend(),
        prediction,
        history,
        paceSeconds: tracker.currentSeconds(),
      },
      clock.now(),
    );
    widgetHandle?.setContent?.(widget.element);
    windowView.updateStats(engine.stats(), tracker.windowStats());
    // tooltip na koniec: starszy klient moze nie zwracac handle i jedynie
    // on nie moze zablokowac odswiezania pozostalych powierzchni
    chipTip?.update?.(
      buildTooltip({
        level: engine.level,
        trend: engine.filteredTrend(),
        prediction,
      }),
    );
    // mapa na końcu: overlay jest czysto wizualny i nie może zablokować
    // odświeżania pozostałych powierzchni
    mapRange?.invalidate();
    mapMarker?.invalidate();
  }

  // --- adaptery ---
  const unsubGmcp = createGmcpCharStateAdapter(api.events, {
    setLevel: (level) => {
      engine.setLevel(level);
      history.push({ t: clock.now(), level: engine.level });
      trimHistory();
      maybeSavePace();
      refresh();
    },
  });
  const unsubMapMove = createMapMoveAdapter(api.events, {
    noteMove: () => {
      engine.noteMapMove();
      tracker.noteMove();
      refresh();
    },
  });
  const unsubText = createTextSignalsAdapter(api.triggers as unknown as TextTriggers, {
    // siedzenie i wstawanie: stan obserwowany, nie modelowany (docs/05)
    noteSit: () => refresh(),
    noteStand: () => refresh(),
  });
  const unsubCharacter = createCharacterAdapter(api.character, () => {
    engine.reset();
    tracker.reset();
    livePredict.reset();
    history.length = 0;
    refresh();
  });

  // początkowy poziom ze snapshotu GMCP — chip działa od razu po zalogowaniu
  const snapshot = api.gmcp.get();
  const initialFatigue = snapshot?.char?.state?.fatigue;
  if (typeof initialFatigue === "number" && Number.isFinite(initialFatigue)) {
    engine.setLevel(initialFatigue);
    history.push({ t: clock.now(), level: engine.level });
  }

  // odświeżanie co sekundę: statystyki, zapis tempa, odświeżenie
  // wyświetlania (liczby szacunków zmieniają się tylko ze współczynnikami)
  const interval = setInterval(() => {
    maybeSavePace();
    refresh();
  }, 1000);
  (interval as unknown as { unref?: () => void }).unref?.();

  // --- okno i alias ---
  // Domyslny rozmiar pod pelna zakladke ustawien bez przewijania:
  // szerokosc 480 zwija legende i opisy do 3-4 wierszy, wysokosc 600
  // pokrywa piec wierszy ustawien + przycisk + opis widzetu + legende.
  popupHandle = await api.ui.registerPersistentPopup({
    id: "arkbieg",
    title: "ArkBieg",
    initialWidth: 480,
    initialHeight: 450,
    createContent: () => windowView.element,
  });
  const aliasId = api.aliases.register(/^\/arkbieg$/, () => {
    void popupHandle?.open();
    return true;
  });
  const menuEntry = api.ui.addPopupMenuEntry("ArkBieg", () => {
    void popupHandle?.open();
  });

  refresh();

  cleanup = () => {
    destroyed = true;
    clearInterval(interval);
    unsubGmcp();
    unsubMapMove();
    unsubText();
    unsubCharacter();
    api.aliases.remove(aliasId);
    menuEntry.remove();
    chipTip?.remove?.();
    widgetTip?.remove?.();
    footerHandle?.element?.removeEventListener("click", openWindow);
    widgetHandle?.element?.removeEventListener("click", openWindow);
    widgetHandle.remove();
    footerHandle.remove();
    mapRange?.dispose();
    mapMarker?.dispose();
    maybeSavePace(true);
    popupHandle?.close();
    cleanup = null;
  };

  return {
    name: PLUGIN_NAME,
    version: PLUGIN_VERSION,
    author: PLUGIN_AUTHOR,
    description: PLUGIN_DESCRIPTION,
  };
}

export function destroy(): void {
  // Zdejmuje nasłuchy, timery i triggery niesprzątane automatycznie
  // przez klienta. Bezpieczne przy wielokrotnym wywołaniu.
  cleanup?.();
}
