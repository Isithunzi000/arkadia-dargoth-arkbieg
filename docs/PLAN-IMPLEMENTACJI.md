# Plan implementacji — dokument roboczy

> Dokument roboczy opisujący kolejność budowy pluginu. Do usunięcia z
> repo przed pierwszym wydaniem, gdy wszystkie etapy zostaną wykonane
> w całości. Stan na 2026-12-01.

## Założenia nadrzędne

- Wzorzec repozytorium: ArkMail (pojedynczy plugin TypeScript).
- Kolejność pracy: najpierw test na nowe zachowanie, sprawdzany
  lokalnie na dotychczasowym kodzie, potem implementacja; test i
  poprawka w jednym commicie. Integracja na serwerze CI służy
  wyłącznie do potwierdzenia, nigdy do wykazywania błędów.
- Commity: opisy ASCII, rzeczowe, po jednym na krok.
- Plugin w 100% pasywny: nie wysyła komend do gry (pełna treść:
  `06-ZGODNOSC-REGULAMIN.md`); kontrola skanuje zbudowany pakiet pod
  kątem jakiejkolwiek wysyłki komend.
- Kolorystyka wyłącznie z tokenów `--popup-*`; tekst nigdy w kolorze
  semantycznym (pełna treść: `07-UI.md`).
- Pieczęć wersji (meta.ts, plugin.json, nazwa paczki) i jej wydanie
  (tag, GitHub Release z jednym zasobem i sumą kontrolną) to jedna
  jednostka pracy. Publikacja w katalogu pluginów wymaga osobnego,
  jawnego polecenia.

## Etap A — szkielet repozytorium

1. `package.json` — commonjs, node >=26; narzędzia: typescript 5.6+,
   esbuild 0.28+, typy node 26, typy react 19, happy-dom. Skrypty:
   test (kompilacja do katalogu roboczego i `node --test`),
   typecheck, build, bundle.
2. `tsconfig.test.json` — tryb strict, ES2022, NodeNext; typy API
   klienta z pakietu `@arkadia/plugin-types` (alias instalacyjny
   `@dargoth-client/plugin-types`; awaryjnie kopia lokalna jak w
   ArkMailu — decyzja przy starcie etapu).
3. `src/arkbieg/`: `plugin.json` (entryPoint, metadane z ustalonego
   opisu), `meta.ts` (jedyne źródło numeru wersji), `index.ts`
   (minimalny init i destroy).
4. `scripts/bundle.mjs` + `scripts/build.js` — zaadaptowane z
   ArkMaila.
5. `tests/version.test.mjs` — kontrola zgodności wersji (meta.ts z
   plugin.json).
6. `.github/workflows/build.yml` — typecheck, test, build przy
   zapisie (z filtrem ścieżek, obok istniejącego workflow
   „Anonimowosc").

Uwaga: etap buduje infrastrukturę, nie logikę — nie ma tu jeszcze
zachowania, na którym można by wykazać test nieprzechodzący.

## Etap B — silnik pomiarowy (`core/`, czysta logika)

1. `core/levels.ts` — skala 0–9: nazwy w mianowniku, mapowanie
   wzorców ASCII na wyświetlane warianty z diakrytykami, progi
   kolorów trendu (0–3, 4–6, 7–9).
2. `core/clock.ts` — wstrzykiwalne źródło czasu (deterministyczne
   testy; bez bezpośrednich odczytów zegara w logice).
3. `core/pace.ts` — tempo kroku per tempo gry (wzór z `move.ts`
   klienta, rozszerzony o `razno`).
4. `core/engine.ts` — pętla pomiarowa: zmiany poziomu, histereza
   ruchu 20 s, wygładzanie stacjonarne 45 s, trzy tryby predykcji
   (bezruch: czas; ruch: lokacje razy tempo; spadek: licznik do
   pełnej regeneracji), liczniki statystyk sesji.
5. Testy jednostkowe z deterministycznym zegarem: histereza
   (przypadki graniczne), wygładzanie ticków impulsowych, wszystkie
   tryby predykcji, zerowanie statystyk. Dla każdego modułu: test
   zapisany przeciwko pustemu modułowi i wykazany lokalnie jako
   nieprzechodzący, potem implementacja w tym samym commicie.

## Etap C — adaptery wejść (`adapters/`)

1. `adapters/gmcpCharState.ts` — subskrypcja `gmcp.char.state`
   (scalanie częściowych danych); każda zmiana poziomu = impuls
   silnika.
2. `adapters/mapMove.ts` — zdarzenia wejścia na lokację wyłącznie do
   pomiaru tempa kroku.
3. `adapters/textSignals.ts` — analiza linii tekstu (parsowanie,
   nie wysyłka): tempo z komunikatu ruchu, blokada ruchu, siadanie
   i wstawanie.
4. `adapters/character.ts` — zmiana postaci zeruje statystyki sesji
   (pamięć operacyjna), spójnie z ArkMailem.
5. Testy z atrapą interfejsu API (szyna zdarzeń i migawka GMCP):
   scalanie danych, wszystkie wzorce tekstowe, reset postaci.

## Etap D — ustawienia i zapis

1. `settings/defaults.ts` — wartości domyślne i stałe zakresy
   (próg ostrzeżenia 3–8, zasięg predykcji 1–30, okna czasowe).
2. `settings/store.ts` — zapis wyłącznie w magazynie postaci klienta
   (ustawienia i zmierzone tempo kroku); magazyn wspólny pusty;
   bez bezpośredniego localStorage; akcja przywrócenia wartości
   domyślnych.
3. Testy na atrapy magazynu: zapis i odczyt per postać, przywracanie
   domyślnych, zaciskanie wartości do zakresów.

## Etap E — interfejs użytkownika (`ui/`)

1. `ui/chip.ts` — wskaźnik w stopce (klasy chipów klienta, wartość
   w kolorze tekstu popup, stan niesiony kropką i obwódką),
   widoczność kontekstowa, klik otwiera okno ustawień.
2. `ui/tooltip.ts` — karta podpowiedzi klienta (nagłówek, wiersze
   etykieta–wartość, opis kliknięcia), odświeżana na bieżąco.
3. `ui/window.ts` — okno `/arkbieg`: zakładki Ustawienia i
   Statystyki, kontrolki klasy `popup-*`, wartości krokowe, podpowiedzi
   przy wierszach, legenda skali na dole, wartości statystyk
   wyrównane do prawej.
4. `ui/widget.ts` — opcjonalny widżet: pasek segmentów czasowych
   (ostatnie 10 minut, segment około 10 s, kolor = poziom, krawędź
   prawa = teraz, wskazanie segmentu pokazuje poziom i godzinę);
   pusty widżet ukryty.
5. Testy (happy-dom): budowa sekcji, przełączanie zakładek, kroki
   wartości z zaciskaniem do zakresów, legenda. Odniesienie
   wizualne: makiety v6 w katalogu roboczym projektu.

## Etap F — integracja i wydanie 1.0.0

1. `index.ts` — połączenie wszystkich modułów; `destroy()` zdejmuje
   nasłuchy, timery i trigery niew sprzątane przez klienta; alias
   `/arkbieg`; stały identyfikator pluginu.
2. Test integracyjny: pełny scenariusz sesji na atrapy API (dane
   GMCP i linie tekstu → stany wskaźnika, prognozy, statystyki).
3. Kontrola pasywności: skan zbudowanego pakietu pod kątem jakiejkolwiek
   wysyłki komend do gry.
4. Pełne bramki jakości: anonimowość, typecheck, test, build, bundle.
5. Pieczęć wersji 1.0.0 i wydanie w jednym przebiegu: meta.ts zgodne
   z plugin.json i nazwą paczki `releases/arkbieg_1_0_0.zip`, tag
   `v1.0.0`, GitHub Release „ArkBieg v1.0.0" z dokładnie jednym
   zasobem i sumą SHA-256 w opisie.
6. Po wydaniu: punkty weryfikacji na żywo w grze (oznaczone w
   dokumentach źródłowych) wykonuje właściciel; ewentualne korekty
   parametrów (zwłaszcza okna wygładzania 45 s — próbka 88
   interwałów z 7 sesji, oznaczona w `01-ZRODLA-DANYCH.md` jako do
   weryfikacji na żywo) jako osobny etap poprawek.

## Otwarte decyzje do zamknięcia przy starcie

1. Źródło typów API: pakiet npm (preferowane, aktualizuje się z
   klientem) albo kopia lokalna jak w ArkMailu — rozstrzygnięcie
   dostępnością rejestru npm ze środowiska budującego.
2. Dokładny kształt danych `gmcp.char.state` (pole poziomu
   zmęczenia) — weryfikacja w typach przy Etapie C; semantyka
   scalania częściowych danych potwierdzona wcześniej w źródłach
   klienta.
