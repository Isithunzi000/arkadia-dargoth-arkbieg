# Źródła zewnętrzne — klient Delwinga i skrypty tjurczyka

> Analiza: 2026-12-01. Repo: `Delwing/arkadia-web-client-extension`
> (klient www/Dargoth) oraz `tjurczyk/arkadia` (skrypty Mudletowe).

## 1. Klient Delwinga (arkadia-web-client-extension)

### Potwierdzenie zakresu `fatigue` 0–9 (10 wartości)

- `src/ui/web/bossKey/vitals.ts`: `const FATIGUE_MAX = 9` — komentarz:
  „GMCP `fatigue` runs 0 (rested) to 9 (spent)".
- `src/ui/web/footer/vitalsModel.ts`: `fatigue: { max: 9, flip: true }`.
- Spec forum mówi 0–8 — **klient u Delwinga i skrypty tjurczyka
  używają 0–9**, zgodnie z 10 tekstowymi poziomami gry. Przyjmujemy
  0–9; spec forum traktujemy jako nieaktualną w tym punkcie.

### Char.State przychodzi CZĘŚCIOWO — tylko zmienione pola

- `src/ui/web/footer/charStateStore.ts`: „the game sends only what
  changed, so a vital may not come again for a long while" — plugin
  MUSI scalać zdarzenia we własny snapshot (`{...state, ...next}`).
- `src/client/scripts/userTriggers.ts` (evaluateCondition): pole
  nieobecne w ładunku nie zalicza żadnego warunku — to nie błąd, to
  semantyka protokołu.

### Nazwa poziomu tekstowa nie istnieje w kliencie

Klient nie mapuje `fatigue` na teksty („wypoczety" itd.) — pokazuje
liczby/paski. Mapowanie 0–9 ↔ 10 komunikatów ustalamy po polskich
etykietach z 00-USTALENIA.md (kolejność poziomów z logów).

### Klient sam reaguje na stopper zmęczenia

`src/client/scripts/noExitHighlight.ts` — trigger na
`Jestes tak zmeczon[ya], ze nie mozesz dalej podazac w tym kierunku.`
(oraz `Nie widzisz zadnego wyjscia...`), koloruje linię. To wbudowana
funkcja klienta — plugin nie musi jej dublować, ale może na nią
reaktywnie zerować prognozę (realizacja stoppera).

### Infrastruktura zdarzeń (do wykorzystania w pluginie)

- `src/shared/events/clientEvents.ts`: `gmcp.char.state`,
  `gmcp.room.info`, `gmcp.room.time`, `mapMove` itd.
- Skrypty klienta konsumują przez `client.on('gmcp.char.state', ...)`
  — w pluginach Dargoth odpowiednik: `api.events.on(...)`.

## 2. Skrypty tjurczyka (tjurczyk/arkadia, Lua, Mudlet)

- `skrypty/character/core.lua`: `state.fatigue` inicjalizowane -1
  (nieznane), `scripts.character.break_fatigue_level = 9` — próg
  decyzyjny dla przerywania akcji (przełamania obrony) przy
  zmęczeniu > 9 (czyli nigdy ręcznie) / <= 9. Potwierdza zakres 0–9.
- `skrypty/ui/footer_main_modes.lua`: tabela kolorów
  `footer_bar.fatigue.background[0..9]` — 10 komórek, progi kolorów:
  0–3 zielony, 4–6 żółty, 7–9 czerwony. Gotowa skala wizualna do
  przejęcia do ArkBiegu (spójna z ekosystemem).
- `skrypty/character/character_gmcp_updater.lua`: obsługa
  `gmcp.char.state` przez merge pól do `scripts.character.state`.
- „Tryby chodzenia" w skryptach (`amap.walk_mode`) to tryby
  skradania (przemykanie), NIE tempa biegu — bez znaczenia dla
  ArkBiegu.
- Skrypty nie mają systemu tempa/prognozy zmęczenia przy ruchu —
  ArkBieg nie duplikuje istniejącej funkcjonalności ekosystemu.

## Wnioski łączne

1. Zakres `fatigue` 0–9 — pewny (trzy niezależne źródła: logi,
   klient Delwinga, skrypty tjurczyka).
2. Merge częściowych ładunków Char.State — obowiązkowy.
3. Stopper na poziomie 9 — pewny, klient sam go podświetla.
4. Skala kolorów 0–3/4–6/7–9 — do odtworzenia w UI pluginu.
5. Luka produktowa: nikt w ekosystemie nie robi adaptacyjnego
   tempomatu zmęczenia — ArkBieg jest nowatorski, bez kolizji.
