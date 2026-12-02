import "./dom.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ArkBiegWindow } from "../../src/arkbieg/ui/window.js";
import { DEFAULT_SETTINGS } from "../../src/arkbieg/settings/defaults.js";
import { PLUGIN_VERSION, PLUGIN_BUILD_DATE } from "../../src/arkbieg/meta.js";

function setup() {
  return new ArkBiegWindow(
    { ...DEFAULT_SETTINGS },
    {
      onSettingsChange: () => undefined,
      onRestoreDefaults: () => undefined,
    },
    () => ({ update: () => undefined, remove: () => undefined }),
  );
}

test("stopka: obie zakladki maja wersje i date buildu", () => {
  const win = setup();
  const footers = win.element.querySelectorAll(".arkbieg-version-footer");
  assert.equal(footers.length, 2); // jedna na koncu kazdego panelu
  for (const f of Array.from(footers)) {
    assert.equal(f.textContent, `v${PLUGIN_VERSION} | ${PLUGIN_BUILD_DATE}`);
  }
});

test("stopka: ostatni element panelu, bez wplywu na kolejnosc zakladek", () => {
  const win = setup();
  const panels = win.element.querySelectorAll("[role='tabpanel']");
  assert.equal(panels.length, 2);
  for (const p of Array.from(panels)) {
    assert.equal(p.lastElementChild?.className, "arkbieg-version-footer");
  }
  win.showTab("stats");
  assert.equal(win.currentTab, "stats");
  win.showTab("settings");
  assert.equal(win.currentTab, "settings");
});

test("stopka: maly przygaszony tekst wyrownany do prawej, zawija sie", () => {
  const win = setup();
  const f = win.element.querySelector(".arkbieg-version-footer") as HTMLElement;
  assert.ok(f.style.fontSize.includes("11px"));
  assert.equal(f.style.textAlign, "right");
  assert.equal(f.style.overflowWrap, "anywhere");
  assert.ok(f.style.color.length > 0);
});
