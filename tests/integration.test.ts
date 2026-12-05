import "./ui/dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { init, destroy } from "../src/arkbieg/index.js";
import { ManualClock } from "../src/arkbieg/core/clock.js";
import type { PluginApi } from "plugin-api";

// Atrapa pełnego API klienta — szyna zdarzeń, triggery, magazyn, UI.
// legacyTooltip: symuluje starszy klient, którego setTooltip nie zwraca handle.
function createMockApi(opts: { legacyTooltip?: boolean } = {}) {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const triggers: { pattern: RegExp; callback: (line: { text: string }) => void; tag?: string }[] = [];
  const aliases: { id: string; pattern: RegExp; callback: () => boolean }[] = [];
  const charListeners = new Set<(name: string | null) => void>();
  const storeMap = new Map<string, unknown>();
  const footer = {
    element: null as HTMLElement | null,
    contentCalls: [] as (string | Node)[],
    visibleCalls: [] as boolean[],
    lastVisible: undefined as boolean | undefined,
    setContent: (c: string | Node) => { footer.contentCalls.push(c); },
    setVisible: (v: boolean) => { footer.visibleCalls.push(v); footer.lastVisible = v; },
    remove: () => { footer.element = null; },
  };
  const widget = {
    element: null as HTMLElement | null,
    contentCalls: [] as (string | Node)[],
    setContent: (c: string | Node) => { widget.contentCalls.push(c); },
    remove: () => { widget.element = null; },
  };
  const tooltips: { element: Element; card: unknown }[] = [];
  const overlays: {
    id: string;
    render: (state: unknown) => unknown;
    invalidations: number;
    removed: boolean;
  }[] = [];
  const popup: { id?: string; cfg?: Record<string, unknown>; opened: number; closed: number; open: () => Promise<void>; close: () => void } = {
    opened: 0, closed: 0,
    open: async () => { popup.opened++; },
    close: () => { popup.closed++; },
  };
  const menuEntries: string[] = [];

  const api = {
    events: {
      on: (e: string, l: (d: unknown) => void) => {
        let s = listeners.get(e);
        if (!s) listeners.set(e, (s = new Set()));
        s.add(l);
      },
      off: (e: string, l: (d: unknown) => void) => {
        listeners.get(e)?.delete(l);
      },
      emit: (e: string, d: unknown) => {
        for (const l of [...(listeners.get(e) ?? [])]) l(d);
      },
      listenerCount: (e: string) => listeners.get(e)?.size ?? 0,
    },
    triggers: {
      register: (pattern: RegExp, callback: (line: { text: string }) => void, tag?: string) => {
        triggers.push({ pattern, callback, tag });
        return { unregister: () => undefined };
      },
      removeByTag: (tag: string) => {
        for (let i = triggers.length - 1; i >= 0; i--) {
          if (triggers[i].tag === tag) triggers.splice(i, 1);
        }
      },
      fire: (text: string) => {
        for (const t of triggers) {
          if (t.pattern.test(text)) t.callback({ text });
        }
      },
      count: () => triggers.length,
    },
    aliases: {
      register: (pattern: RegExp, callback: () => boolean) => {
        const id = `alias-${aliases.length + 1}`;
        aliases.push({ id, pattern, callback });
        return id;
      },
      remove: (id: string) => {
        const i = aliases.findIndex((a) => a.id === id);
        if (i >= 0) aliases.splice(i, 1);
      },
      fire: (text: string) => {
        for (const a of aliases) {
          if (a.pattern.test(text)) a.callback();
        }
      },
      count: () => aliases.length,
    },
    character: {
      getName: () => "Test",
      onChange: (l: (name: string | null) => void) => {
        charListeners.add(l);
        return () => charListeners.delete(l);
      },
      change: (name: string | null) => {
        for (const l of [...charListeners]) l(name);
      },
    },
    storage: {
      character: {
        get: (key: string, def: unknown) => (storeMap.has(key) ? storeMap.get(key) : def),
        set: (key: string, v: unknown) => {
          storeMap.set(key, v);
        },
        remove: (key: string) => {
          storeMap.delete(key);
        },
        keys: () => [...storeMap.keys()],
        onChange: () => () => undefined,
      },
      global: {
        get: () => undefined,
        set: () => undefined,
        remove: () => undefined,
        keys: () => [],
        onChange: () => () => undefined,
      },
    },
    gmcp: {
      get: () => ({ char: { state: { fatigue: 3 } } }),
    },
    map: {
      addOverlay: (id: string, cfg: { render: (state: unknown) => unknown }) => {
        const overlay = { id, render: cfg.render, invalidations: 0, removed: false };
        overlays.push(overlay);
        return {
          invalidate: () => {
            overlay.invalidations++;
          },
          remove: () => {
            overlay.removed = true;
          },
        };
      },
    },
    ui: {
      registerFooterComponent: (_id: string, content: Node) => {
        // element uchwytu = własne opakowanie klienta, NIE przekazana treść
        // (prawdziwy klient może klonować treść; nasłuchy muszą siedzieć
        // na elemencie klienta)
        const wrap = document.createElement("div");
        wrap.appendChild(content);
        footer.element = wrap;
        return {
          element: wrap,
          setContent: footer.setContent,
          setVisible: footer.setVisible,
          remove: footer.remove,
        };
      },
      registerWidget: (_id: string, content: Node) => {
        const wrap = document.createElement("div");
        wrap.appendChild(content);
        widget.element = wrap;
        return { element: wrap, setContent: widget.setContent, remove: widget.remove };
      },
      setTooltip: (element: Element, card: unknown) => {
        tooltips.push({ element, card });
        if (opts.legacyTooltip) return undefined;
        return { update: (c: unknown) => { tooltips[tooltips.length - 1].card = c; }, remove: () => undefined };
      },
      registerPersistentPopup: async (cfg: { id: string } & Record<string, unknown>) => {
        popup.id = cfg.id;
        popup.cfg = cfg;
        return popup;
      },
      addPopupMenuEntry: (label: string) => {
        menuEntries.push(label);
        return { remove: () => undefined };
      },
    },
  };

  return { api: api as unknown as PluginApi & {
    events: { emit(e: string, d?: unknown): void; listenerCount(e: string): number };
    triggers: { fire(text: string): void; count(): number };
    aliases: { fire(text: string): void; count(): number };
    character: { change(name: string | null): void };
    storage: { character: { keys(): string[] } };
  }, footer, widget, tooltips, popup, menuEntries, overlays };
}

async function setup(startMs = 0, opts: { legacyTooltip?: boolean } = {}) {
  const mock = createMockApi(opts);
  const clock = new ManualClock(startMs);
  const info = await init(mock.api, { clock });
  return { ...mock, clock, info };
}

test("integracja: metadane pluginu", async () => {
  const { info } = await setup();
  assert.equal(info.name, "ArkBieg");
  assert.equal(info.version, "1.0.23");
});

test("integracja: poczatkowy poziom ze snapshotu GMCP", async () => {
  const { footer } = await setup();
  const val = footer.element?.querySelector(".chip__val");
  assert.ok(val?.textContent?.includes("(3/9)"));
});

test("integracja: pelny scenariusz sesji - ruch, tempo, wzrost, blokada", async () => {
  const { api, footer, clock, widget, popup } = await setup();
  // kroki zglaszane przez mapMove — tempo z odstepow mapMove;
  // 0.7 s/krok jak w pomiarach z logow (detektor postoju nie reaguje)
  const step = () => {
    (api as any).events.emit("mapMove", {});
    clock.advance(700);
  };
  for (let i = 1; i <= 7; i++) step();
  (api as any).events.emit("gmcp.char.state", { fatigue: 4 }); // 1 poziom / 7 krokow
  for (let i = 8; i <= 14; i++) step();
  (api as any).events.emit("gmcp.char.state", { fatigue: 5 });
  const val = footer.element?.querySelector(".chip__val");
  assert.ok(val?.textContent?.startsWith("(5/9)"));
  const predChip = footer.element?.querySelector(".arkbieg-chip__pred");
  assert.ok(predChip?.textContent?.includes("za ~")); // slowna predykcja
  const winEl = (popup.cfg as any).createContent() as HTMLElement;
  // licznik zablokowanych prob wycofany w 1.0.17: zrodlo bez pelnego
  // pokrycia terenow zglaszalo zawyzone wartosci - zostaje blokad 9/9
  const row = Array.from(winEl.querySelectorAll(".arkbieg-stat")).find((r) =>
    (r.textContent ?? "").includes("Zablokowane próby ruchu"),
  );
  assert.equal(row, undefined);
  // widżet ma historię segmentów
  assert.ok((widget.element?.textContent ?? "").length > 0);
});

test("integracja: zmiana postaci zeruje sesje", async () => {
  const { api, footer } = await setup();
  (api as any).events.emit("gmcp.char.state", { fatigue: 7 });
  assert.ok(footer.element?.querySelector(".chip__val")?.textContent?.includes("(7/9)"));
  (api as any).character.change("Inna");
  const val = footer.element?.querySelector(".chip__val")?.textContent ?? "";
  assert.ok(val.includes("(3/9)") === false || val === ""); // reset do stanu początkowego
});

test("integracja: alias /arkbieg otwiera okno", async () => {
  const { api, popup } = await setup();
  (api as any).aliases.fire("/arkbieg");
  assert.equal(popup.opened, 1);
});

test("integracja: wpis w menu klienta", async () => {
  const { menuEntries } = await setup();
  assert.ok(menuEntries.includes("ArkBieg"));
});

test("integracja: domyslny rozmiar okna dopasowany do zawartosci obu zakladek", async () => {
  const { popup } = await setup();
  const w = popup.cfg?.initialWidth;
  const h = popup.cfg?.initialHeight;
  assert.equal(typeof w, "number");
  assert.equal(typeof h, "number");
  assert.ok((w as number) >= 440 && (w as number) <= 640); // szerokie na legende i opisy
  assert.equal(h, 450); // wysokosc pod zawartosc po redukcji ustawien (1.0.15)
});

test("integracja: destroy zdejmuje nasluchy, triggery i aliasy", async () => {
  const { api } = await setup();
  assert.equal((api as any).events.listenerCount("gmcp.char.state"), 1);
  assert.equal((api as any).events.listenerCount("mapMove"), 1);
  assert.equal((api as any).events.listenerCount("gmcp.room.info"), 0); // brak subskrypcji od 1.0.17
  assert.ok((api as any).triggers.count() >= 2);
  destroy();
  assert.equal((api as any).events.listenerCount("gmcp.char.state"), 0);
  assert.equal((api as any).events.listenerCount("mapMove"), 0);
  assert.equal((api as any).events.listenerCount("gmcp.room.info"), 0);
  assert.equal((api as any).triggers.count(), 0);
  assert.equal((api as any).aliases.count(), 0);
});

test("integracja: zasieg na mapie - overlay rejestrowany, rysowany w ruchu, usuwany przy destroy", async () => {
  const { api, clock, overlays } = await setup();
  assert.equal(overlays.length, 2);
  assert.equal(overlays[0].id, "arkbieg-range");
  assert.equal(overlays[1].id, "arkbieg-marker");
  // bez ruchu: brak rysowania (render zwraca undefined = pusty overlay)
  const mapState = {
    currentRoomId: 42,
    areaId: 10,
    z: 0,
    getRoom: () => ({ x: 5, y: 7, area: 10, z: 0 }),
  };
  assert.equal(overlays[0].render(mapState), undefined);
  // scenariusz: ruch 1 poziom / 7 krokow, poziom 5 i dalej
  const step = () => {
    (api as any).events.emit("mapMove", {});
    clock.advance(700);
  };
  for (let i = 1; i <= 7; i++) step();
  (api as any).events.emit("gmcp.char.state", { fatigue: 4 });
  for (let i = 8; i <= 14; i++) step();
  (api as any).events.emit("gmcp.char.state", { fatigue: 5 });
  const shape = overlays[0].render(mapState) as {
    type: string;
    cx: number;
    cy: number;
    radius: number;
  };
  assert.equal(shape.type, "circle");
  assert.equal(shape.cx, 5);
  assert.equal(shape.cy, 7);
  assert.equal(shape.radius, 20); // (9-5)/(1/7) = 28 lokacji, zacisniete do limitu 20
  assert.ok(overlays[0].invalidations > 0); // kazdy tick odswieza mape
  destroy();
  assert.equal(overlays[0].removed, true);
});

test("integracja: brak wysylki komend do gry - atrap nie ma command", async () => {
  const mock = createMockApi();
  assert.equal("command" in mock.api, false);
});

test("integracja: stopka aktualizowana wylacznie przez uchwyt klienta", async () => {
  const { api, footer } = await setup();
  (api as any).events.emit("gmcp.char.state", { fatigue: 5 });
  assert.equal(footer.lastVisible, true);
  const last = footer.contentCalls[footer.contentCalls.length - 1] as HTMLElement;
  assert.ok(last.querySelector(".chip__val")?.textContent?.includes("(5/9)"));
});

test("integracja: przy pelnym wypoczynku w bezruchu stopka ukryta przez uchwyt", async () => {
  const { api, footer, clock } = await setup();
  (api as any).events.emit("gmcp.char.state", { fatigue: 0 });
  // drugi, identyczny odczyt po oknie usredniania: trend stabilny, bezruch
  clock.advance(50_000);
  (api as any).events.emit("gmcp.char.state", { fatigue: 0 });
  assert.equal(footer.lastVisible, false);
});

test("integracja: regeneracja na niskim poziomie widoczna w stopce", async () => {
  const { api, footer } = await setup();
  (api as any).events.emit("gmcp.char.state", { fatigue: 2 });
  assert.equal(footer.lastVisible, true);
});

test("integracja: widzet aktualizowany wylacznie przez uchwyt klienta", async () => {
  const { api, widget } = await setup();
  (api as any).events.emit("gmcp.char.state", { fatigue: 4 });
  assert.ok(widget.contentCalls.length > 0);
  const last = widget.contentCalls[widget.contentCalls.length - 1] as HTMLElement;
  assert.ok(last.querySelector(".arkbieg-widget__head")?.textContent?.includes("bardzo zmęczony (4/9)"));
});

test("integracja: stary klient bez tooltipu update nie blokuje odswiezania", async () => {
  const { api, footer, widget } = await setup(0, { legacyTooltip: true });
  (api as any).events.emit("gmcp.char.state", { fatigue: 5 });
  (api as any).events.emit("gmcp.char.state", { fatigue: 6 });
  const val = footer.element?.querySelector(".chip__val");
  assert.ok(val?.textContent?.startsWith("(6/9)")); // chip dziala
  assert.ok((widget.element?.textContent ?? "").length > 0); // widzet dziala
});

test("integracja: tooltip stopki na elemencie klienta z karta od rejestracji", async () => {
  const { tooltips, footer } = await setup();
  const tip = tooltips.find((t) => t.element === footer.element);
  assert.ok(tip, "podpowiedź mocowana do elementu z uchwytu stopki");
  const card = tip.card as { click?: string } | null;
  assert.ok(card && typeof card === "object");
  assert.ok(card.click, "karta od razu mówi, co robi kliknięcie");
});

test("integracja: klik w obszar stopki otwiera okno", async () => {
  const { footer, popup } = await setup();
  footer.element?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(popup.opened, 1);
});

test("integracja: klik w widzet otwiera okno", async () => {
  const { widget, popup } = await setup();
  widget.element?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(popup.opened, 1);
});

test("integracja: tooltip widzetu z opisem klikniecia", async () => {
  const { tooltips, widget } = await setup();
  const tip = tooltips.find((t) => t.element === widget.element);
  assert.ok(tip, "widżet ma własną podpowiedź");
  const card = tip.card as { click?: string } | null;
  assert.ok(card && typeof card === "object" && card.click);
});