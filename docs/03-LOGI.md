# Analiza logów sesji — empiryczne podstawy ArkBieg

> Źródło: `logi_2026-08-26.7z` (576 sesji, 1.1 GB HTML, znaczniki czasu
> milisekundowe na linię). Ekstrakcja: 697 417 linii ruchu/stanu,
> 89 182 linii kluczowych stanów. Data analizy: 2026-12-01.

## Format logu (klient Dargoth)

- Echokomenda gracza: `→ n` (strzałka + komenda).
- Wejście na lokację: linia(linie) opisu + ewentualnie zawartość +
  linia znaku zachęty `>`.
- Komunikat ruchu gry: `Ruszasz <tempo> na <kierunek>.`
- Samodzielne zgłoszenie zmiany zmęczenia: `Jestes <poziom>.` —
  pojawia się WYŁĄCZNIE przy zmianie poziomu (tylko 708 powtórzeń
  tego samego poziomu na 43 461 zgłoszeń — to szum/granice, nie
  raporty okresowe).
- Krzyżówka z opisem lokacji: `Czujesz sie bezpiecznie i jestes
  <poziom>.` — ta wersja występuje w opisie lokacji przy wejściu.

## Skala zmęczenia — 10 poziomów (potwierdzone liczbami)

| Lp | Komunikat (bez diakrytyków) |
|---|---|
| 0 | w pelni wypoczety |
| 1 | wypoczety |
| 2 | troche zmeczony |
| 3 | zmeczony |
| 4 | bardzo zmeczony |
| 5 | nieco wyczerpany |
| 6 | wyczerpany |
| 7 | bardzo wyczerpany |
| 8 | wycienczony |
| 9 | calkowicie wycienczony |

Liczności w logach: poziom 1 — 9275, 2 — 6393, 3 — 5116, 4 — 4333,
5 — 3662, 6 — 3058, 7 — 2617, 8 — 2357, 9 — 1132.

## KLUCZOWE: twardy stopper jest dokładnie na poziomie 9

`Jestes tak zmeczony, ze nie mozesz dalej podazac w tym kierunku.`
(801 wystąpień) — w **100% przypadków** poprzedzone poziomem 9
(800/800 dopasowanych). To potwierdza: poziom 9 = utrata zdolności
ruchu. Czerwona linia tempomatu. (Potwierdza też regex klienta
Delwinga `noExitHighlight.ts`.)

## Nazwy tempa — gra nadaje je sama, z obserwowanej kadencji komend

Tempo NIE jest ustawiane komendą (w logach zero komend typu
`biegnij`/`marsz` — tempo wynika z tempa wysyłania komend
kierunkowych). Gra raportuje je w komunikacie ruchu:

| Tempo | Wystąpienia | Mediana odstępu komend |
|---|---|---|
| szybkim biegiem | 42 935 | 0.46 s |
| razno | 2 553 | 0.74 s |
| biegiem | 3 751 | 1.73 s |
| truchtem | 1 512 | 2.77 s |
| niespiesznie | 2 450 | 3.23 s |
| marszem | 5 124 | 3.44 s |

Warianty terenowe w komunikacie: `... przez wode`, `... przez most`,
`... pod gorke, wspinajac sie` — gra sama mówi, kiedy teren zmienia
prędkość.

Wniosek projektowy (2026-12-01, korekta): wskazówki „zwolnij" NIE ma
w UI — gracz widzi trend i prognozę, decyzję podejmuje sam. Wcześniejsza
wersja dokumentu rozważała wskazówkę „klikaj rzadziej" jako opcję
produktową — decyzja użytkownika: rekomendacje kierunkowe wycofane
z chipa, karty szczegółów i widżetu (docs/07, aktualizacja 5).

## Empiryczna dynamika zmęczenia (fragment sesji 1768519026175)

Sprint `szybkim biegiem` od poziomu 3: kolejne poziomy co ~2–4 s
(3→4: 2.5 s, 4→5: 3.5 s, 5→6: 2.1 s, 6→7: 5.7 s). Pełne wyczerpanie
z poziomu 6 w ~15 sekund.

Regeneracja stojąc: ok. ~20 s na poziom przy niskich poziomach
(7→6→5→4 po ~20 s każdy), pełny spadek 7→0 w ~85 s.

Regeneracja w ruchu: przy tempach `marszem`/`niespiesznie` spadek
poziomu mediana ~7.7–10.5 s (vs ~20 s stojąc) — wolny marsz
regeneruje szybciej niż stanie w miejscu. To potwierdza założenie
„regeneruj w ruchu".

Oscylacja na progu: przy małym wysiłku poziom skacze wokół progu
(1↔2, 2↔3, razem z krótkimi „up" 2–5 s) — typowy szum schodkowy.
Plugin musi uśredniać trend, nie reagować na pojedyncze skoki.

## Rozkłady czasu przejścia poziomu (wszystkie sesje, mediana | średnia, s)

| Tempo | Narastanie (up) | Spadek (down) |
|---|---|---|
| szybkim biegiem | 2.8 \| 20.2 | 3.9 \| 5.9 |
| biegiem | 4.6 \| 13.1 | 4.2 \| 6.5 |
| razno | 4.0 \| 25.0 | 7.0 \| 13.0 |
| truchtem | 5.3 \| 16.0 | 5.7 \| 8.1 |
| niespiesznie | 4.9 \| 16.6 | 10.5 \| 14.8 |
| marszem | 4.9 \| 9.0 | 7.7 \| 12.5 |

Duża wariancja (mediana ≪ średnia) — potwierdza podejście empiryczne:
żadna stała nie wystarczy, trzeba mierzyć bieżący trend u gracza.

## Implikacje dla pętli sterowania ArkBieg

1. Wejścia: `gmcp.char.state.fatigue` (0–9) + `mapMove`/timestamps +
   opcjonalnie etykieta tempa z komunikatu ruchu.
2. Trend = kierunek ostatnich zmian poziomu w oknie czasowym
   (uśredniony, odporny na oscylacje progowe).
3. Sterowanie (decyzja docs/06: wyłącznie doradcze): plugin pokazuje
   trend i licznik czasu (a gdy gracz się rusza — też lokacji) do
   poziomu 9 przy bieżącym tempie; rekomendacje typu „zwolnij"
   wycofane z UI 2026-12-01; plugin nigdy nie wysyła komend.
4. Prognoza: przy narastaniu poziomu co ~3 s (szybki bieg) od poziomu
   6 do stoppera zostaje ~9 s ≈ kilkanaście lokacji — prognoza jest
   realistyczna i krótka, dobrze pasuje do UI „za X lokacji".

## Zmęczenie bez zmiany lokacji (uzupełnienie 2026-12-01)

- 95× `Czujesz sie bardziej zmeczony.` w 7 sesjach — jawny przyrost w
  środku lokacji: walka, wspinaczka, jedzenie, mówienie (konteksty
  zweryfikowane w surowych logach).
- 1109× `Ruszasz <tempo> na <kierunek>, lecz geste krzaki zatrzymuja
  cie.` — nieudane próby ruchu, jedna sesja (Las Loren); tekstowy
  koszt tych prób niepotwierdzony, ale GMCP widzi każdą zmianę.
- Korekta wcześniejszej analizy: 10191/21199 wzrostów poziomu nie miało
  dopasowanego komunikatu udanej zmiany lokacji — dominują ruchy z
  komunikatami spoza listy fraz ekstraktora (fałszywe „braki ruchu"),
  dlatego jedyną wiarygodną miarą zmęczenia jest strumień GMCP, a nie
  tekst.
