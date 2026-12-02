import { test } from "node:test";
import assert from "node:assert/strict";
import { SettingsStore } from "../../src/arkbieg/settings/store.js";
import { DEFAULT_SETTINGS } from "../../src/arkbieg/settings/defaults.js";

// Atrapa magazynu postaci klienta (izolacja per postać symulowana
// osobną atrapą na postać — tak przełącza je klient).
function createMockStore() {
  const map = new Map<string, unknown>();
  return {
    store: {
      get: <T>(key: string, def: T): T =>
        (map.has(key) ? (map.get(key) as T) : def),
      set: <T>(key: string, value: T): void => {
        map.set(key, value);
      },
      remove: (key: string): void => {
        map.delete(key);
      },
    },
    raw: map,
  };
}

test("magazyn: zapis i odczyt ustawien per postac", () => {
  const a = createMockStore();
  const storeA = new SettingsStore(a.store);
  storeA.save({ ...DEFAULT_SETTINGS, warningLevel: 8 });
  const loaded = storeA.load();
  assert.equal(loaded.warningLevel, 8);
  assert.equal(loaded.restMs, DEFAULT_SETTINGS.restMs);
});

test("magazyn: postacie nie widza cudzych ustawien", () => {
  const a = createMockStore();
  const b = createMockStore();
  new SettingsStore(a.store).save({ ...DEFAULT_SETTINGS, warningLevel: 8 });
  const loadedB = new SettingsStore(b.store).load();
  assert.deepEqual(loadedB, DEFAULT_SETTINGS);
});

test("magazyn: brak zapisu daje wartosci domyslne", () => {
  const a = createMockStore();
  assert.deepEqual(new SettingsStore(a.store).load(), DEFAULT_SETTINGS);
});

test("magazyn: przywrocenie domyslnych czysci zapis", () => {
  const a = createMockStore();
  const store = new SettingsStore(a.store);
  store.save({ ...DEFAULT_SETTINGS, warningLevel: 3 });
  const restored = store.restoreDefaults();
  assert.deepEqual(restored, DEFAULT_SETTINGS);
  assert.equal(a.raw.has("settings"), false);
});

test("magazyn: odczyt zaciska recznie zapisane zle wartosci", () => {
  const a = createMockStore();
  a.raw.set("settings", { warningLevel: 99, horizonLoc: "zepsute", restMs: 45_000 });
  const loaded = new SettingsStore(a.store).load();
  assert.equal(loaded.warningLevel, 8);
  assert.equal(loaded.restMs, 45_000);
});

test("magazyn: zapis i odczyt zmierzonego tempa kroku", () => {
  const a = createMockStore();
  const store = new SettingsStore(a.store);
  assert.equal(store.loadPace(), null);
  const pace = { medianSeconds: 5, samples: 12 };
  store.savePace(pace);
  assert.deepEqual(store.loadPace(), pace);
});

test("magazyn: stary zapis per tempo i uszkodzone dane daja null (nie zgaduje)", () => {
  const a = createMockStore();
  // stary kształt: lista per tempo gry — niezgodny z obecnym, odrzucany
  a.raw.set("pace", [{ pace: "marszem", medianSeconds: 5, samples: 12 }]);
  assert.equal(new SettingsStore(a.store).loadPace(), null);
  a.raw.set("pace", { blabla: 1 });
  assert.equal(new SettingsStore(a.store).loadPace(), null);
  a.raw.set("pace", "marszem");
  assert.equal(new SettingsStore(a.store).loadPace(), null);
});
