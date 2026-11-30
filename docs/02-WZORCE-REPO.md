# Wzorce repozytorium — analiza repo wzorcowych (2026-12-01)

Przeanalizowane: `arkadia-dargoth-plugins` (monorepo wielu pluginów),
`arkadia-dargoth-arkmail` (pojedynczy plugin TS — NAJBLIŻSZY WZORCZNIK),
`arkadia-dargoth-arkszept` (plugin czysto JS, e2e Playwright).

## ArkMail jako wzorzec struktury dla ArkBiegu

```
arkadia-dargoth-arkmail/
├── package.json            # commonjs, node>=26, devDeps: esbuild, typescript,
│                           # @types/node 26, @types/react 19, happy-dom,
│                           # fake-indexeddb
├── tsconfig.test.json      # strict, ES2022, NodeNext, paths: plugin-api → types/plugin-api.d.ts
├── types/plugin-api.d.ts   # kopia typów API klienta (6954 linie)
├── src/arkmail/
│   ├── plugin.json         # name, entryPoint, version, metadata (autor, opis)
│   ├── meta.ts             # JEDYNE źródło prawdy o wersji (PLUGIN_VERSION,
│   │                       # PLUGIN_BUILD_DATE) — strażnik tests/version.test.mjs
│   ├── index.ts            # init(api) → PluginInfo, destroy() — ~3400 linii
│   ├── core/               # logika
│   ├── adapters/           # adaptery wejść (gmcp, triggery)
│   └── ui/                 # interfejs
├── tests/                  # node --test, TS kompilowany do out-test,
│                           # część testów .test.ts (silnik), część .test.mjs (strażnicy)
├── docs/                   # PROTOCOL.md, ZASADY.md
├── scripts/                # build.js, bundle.mjs, release.mjs,
│                           # make_release_zip.py, stamp_build_date.py
├── releases/               # arkmail_X_Y_Z.zip — wersjonowana nazwa (potrójny
│                           # strażnik: meta.ts, plugin.json, nazwa zipa)
└── .github/workflows/      # build.yml (typecheck+test+build, filtr ścieżek —
                            # commity samego README nie uruchamiają CI),
                            # release-asset.yml (workflow_dispatch z tagiem)
```

## Zasady pracy z repo arkmail (docs/ZASADY.md) — do przejęcia 1:1

- Test na nowe zachowanie najpierw, sprawdzany lokalnie na konkretnym
  pliku, że pada na starym kodzie; test i poprawka w jednym commicie.
- CI widzi wyłącznie zielone przebiegi; czerwony CI = regresja/awaria,
  nigdy element planu.
- Czerwony push = fix-forward kolejnym commitem, bez wymuszonych pushy.
- Wydania: nazwa „ArkMail vX.Y.Z", opis krótkim językiem użytkownika,
  zakaz żargonu procesowego (fale, RED/GREEN, sha, numery CI).
- Assety: dokładnie jeden zip o wersjonowanej nazwie.
- Commity: polski, rzeczowy, zakaz wulgaryzmów i żargonu procesowego.
- Historii git nie przepisujemy.

## Różnice między wzorcami (kiedy co stosować)

| Cecha | plugins (monorepo) | arkmail | arkszept |
|---|---|---|---|
| Liczba pluginów | wiele (src/truwer, treningi…) | 1 | 1 |
| Język | TS | TS | czysty JS (bez package.json) |
| UI | vanilla DOM | React 19 (api.ui.react) | vanilla |
| Testy | node --test (.ts + .mjs) | node --test + happy-dom | .mjs + Playwright e2e |
| Build | esbuild via scripts/build.js z zipów releases | bundle.mjs + build.js | build_zip.py |
| Wydania | zipy w releases/ | zip w releases/ | dist/arkszept.zip |

## Wniosek dla ArkBiegu

ArkBieg = nowy, pojedynczy plugin TS → **wzorzec arkmail 1:1**:
package.json + tsconfig.test.json + types/plugin-api.d.ts +
src/arkbieg/{plugin.json, meta.ts, index.ts, core/, ui/} + tests/ +
docs/ + scripts/ + releases/ + .github/workflows/build.yml.
Wersje narzędzi: node 26, typescript 5.6+, esbuild 0.28+, @types/node 26
(zgodnie z konwencją najnowszych wersji z innych projektów).

## API klienta — elementy wykorzystane przez istniejące pluginy

- `init(api)` async → `PluginInfo`, opcjonalny `destroy()` (czyszczenie
  triggerów, zdarzeń, timerów).
- `api.events.on/off` — zdarzenia gmcp, mapMove.
- `api.gmcp.get()` — bieżący snapshot GMCP.
- `api.aliases.register/remove` — aliasy typu `/arkbieg`.
- `api.command.send()` — wysyłka komend.
- `api.storage` — mały magazyn klucz-wartość per postać.
- UI przez `api.ui.react`/`api.ui.components` + zmienne CSS motywu
  klienta (zakaz Bootstrapa, polskie etykiety z diakrytyką, komendy
  gry bez diakrytyki).
