# Źródła danych pluginu (GMCP + API klienta)

> Stan wiedzy: 2026-12-01. Potwierdzone w `Specyfikacja GMCP Arkadii.md`
> (transkrypcja wątku forum https://arkadia.rpg.pl/forum/viewtopic.php?t=740)
> oraz w typach API klienta z repo `arkadia-dargoth-arkmail`
> (`types/plugin-api.d.ts`, 6954 linie — aktualna kopia typów).

## Kluczowy wniosek: zmęczenie NIE trzeba parsować z tekstu

GMCP `Char.State` zawiera pole `fatigue: number` (0–8) i jest
**wysyłany automatycznie przy każdej zmianie stanu**, z minimalnym
opóźnieniem (potwierdzone specyfikacją serwerową). W Dargothcie
dostępny jako zdarzenie:

```ts
api.events.on("gmcp.char.state", (state: GmcpCharState) => {
  // state.fatigue — aktualny poziom zmęczenia 0–9
});
```

`GmcpCharState` (typy klienta, weryfikowane w repo arkmail):

```ts
export interface GmcpCharState {
    hp?: number;          // 0–6, kondycja
    mana?: number;        // 0–8
    fatigue?: number;     // 0–9, ZMĘCZENIE
    improve?: number;     // 0–14, postępy
    form?: number;        // 0–6, forma
    intox?: number;       // 0–9
    headache?: number;    // 0–5
    stuffed?: number;     // 0–2, głód
    soaked?: number;      // 0–2, pragnienie
    encumbrance?: number; // 0–5, obciążenie
    panic?: number;       // 0–4
    state?: string;
}
```

Bonus: mimo deklaracji „zero modelowania kontekstu" plugin DARMO
dostaje przez GMCP `encumbrance`, `stuffed` (głód) i `form` — nie
musimy z nich korzystać, ale mogą posłużyć później do wyjaśniania
obserwacji (diagnostyka, nie wejście do pętli).

## Zmiana lokacji (tempo ruchu)

Zdarzenie `mapMove` — typ `void`, odpalane przy każdym ruchu postaci
(po stronie mapy klienta). Do pomiaru delt czasu między lokacjami:

```ts
api.events.on("mapMove", () => { /* Date.now() — delta od poprzedniego */ });
```

Potwierdzone w typach (`ClientEvents` → `"mapMove": void`).

Dodatkowo `gmcp.room.info` daje `map` (współrzędne) i `exits`,
`gmcp.room.time` daje `season` (0–3) i `daylight` — dostępne, ale
zgodnie z decyzją koncepcyjną NIE używane w pętli sterowania.

## Zmęczenie rośnie też BEZ zmiany lokacji (potwierdzone logami, 2026-12-01)

Analiza 576 sesji (ruch.tsv + surowe logi):

- 95× komunikat `Czujesz sie bardziej zmeczony.` — jawny przyrost
  poziomu w środku lokacji, bez wejścia na nową. Konteksty (surowe
  logi): **walka** (rundy bojowe, zasłanianie, wspieranie),
  **wspinaczka** (`Zaczynasz wspinac sie na gore.`),
  **jedzenie** (`Zjadasz ...`), **mówienie** (`Mowisz: ...`).
  To komunikat o przejściu na wyższy poziom — drukuje się niezależnie
  od przyczyny.
- 1109× `Ruszasz <tempo> na <kierunek>, lecz geste krzaki zatrzymuja
  cie.` — nieudane próby ruchu (samej sesji, Las Loren), wszystkie bez
  zmiany lokacji. W tej sesji zero komunikatów `Czujesz sie bardziej
  zmeczony` — tekstowo koszt nieudanej próby nie jest potwierdzony, ale
  GMCP `Char.State` widzi każdą zmianę niezależnie od tego, czy gra ją
  opisała tekstem.
- Wniosek architektoniczny: **pętla pomiarowa napędzana wyłącznie
  zdarzeniami `gmcp.char.state`** (każda zmiana = tick pomiaru; każdy
  tick resetuje/uzupełnia trend). `mapMove` służy wyłącznie do pomiaru
  tempa kroku (delta czasu między lokacjami). Predykcja NIE może
  zakładać stałego kosztu „na lokację" — koszt jest obserwowany
  empirycznie z samego strumienia zmęczenia.
- **Tryby predykcji (decyzja 2026-12-01, doprecyzowana 2026-12-02):**
  predykcja zawsze prowadzi do ekstremum: wzrost → „całkowicie
  wycieńczony" (9/9), spadek → „w pełni wypoczęty" (0/9); bez
  prognozowania następnego stanu. Jednostka predykcji podąża za
  nośnikiem kosztu. Postać nieruchoma + wzrost → predykcja wyłącznie
  czasowa („za ~40 s: całkowicie wycieńczony"). Postać w ruchu + wzrost
  → predykcja ruchowa („za ~12 lokacji ~40 s: całkowicie wycieńczony"),
  czas wyprowadzany z niej (lokacje × tempo). Spadek poziomu → licznik
  regeneracji czasowy, ruch bez znaczenia. Od 1.0.11 prognoza jest
  „żywa”: zakotwiczona w czasie — modelowany poziom dryfuje ze zmierzonym
  tempem od ostatniego zakotwiczenia (nowy odczyt GMCP albo zmiana
  współczynnika zakotwicza od nowa), więc odliczanie do ekstremu tyka
  co sekundę; autorytet poziomu pozostaje GMCP (ekstrapolacja w czasie,
  nie nowe źródło danych). Od 1.0.14 tryb (ruch/postój) bierze się
  z detektora postoju trackera tempa (próg z mediany okna, zacisk
  [1,2; 2,5] s — decyzja poniżej), nie z histerezy ruchu: reakcja
  na postój w całym UI ≤ 2,5 s zamiast 20 s. W trybie stacjonarnym
  ticki są impulsowe (rundy walki) — pomiar w oknie czasowym.
  Kierunek od 1.0.13 liczy filtr alfa-beta; od 1.0.14 postój
  (poziom 1–8) oznacza regenerację od razu, bez czekania na pierwszy
  spadek GMCP (zmierzone ~10 s/poziom, docs/05) — z granicą uczciwości:
  wzrost poziomu od początku postoju pokazuje kierunek rosnący,
  nigdy nie wolno pokazać spadku wbrew GMCP.
- **Parametry wyznaczone empirycznie z logów (2026-12-01, docs/03):**
  - *Histereza ruchu (stała wewnętrzna od 1.0.14):* **20 s**. Służy
    wyłącznie do rozdziału statystyk ruch/bezruch i podziału odcinków
    biegu; nie steruje już reakcją UI na postój (to robi detektor
    tempa). Uzasadnienie: proxy `mapMove` — mediana odstępu między
    udanymi wejściami na lokację 4,7 s; pasożytnicze przełączenia
    koncentrują się w paśmie 15–20 s; powyżej 20 s przerwy są już
    semantycznie postojami.
  - *Jedyne okno pomiaru zmian w bezruchu (od 1.0.14):* **auto**
    (lub 30–120 s, krok 5 s; podłoga auto 45 s, sufit 120 s).
    Karmi zarówno pomiar narastania, jak i regeneracji — wcześniejsze
    dwa osobne okna (45 s / 60 s) scalono, bo różnica nie wynosiła
    się z pomiarów. Mediana interwału między tickami przyrostu w
    bezruchu 25,9 s (p25 19,1 s / p75 39,0 s; próbka ograniczona,
    88 interwałów). Mediana spadku w bezruchu ~10 s/poziom (docs/05,
    duża próbka) i 20 s/poziom (n=81 epizodów, docs/03).

## Adaptacyjne okno uśredniania (decyzja 2026-12-01, wydanie 1.0.6; scalone w 1.0.14)

Stałe okno (45 s / 60 s) jest dobre dla typowego tempa, ale zawodzi na
obu krańcach: przy szybkich zmianach (walka — ticki co kilka sekund)
reaguje ze spóźnieniem, a przy rzadkich (postoje) uśrednia na tyle
krótko, że odczyt skacze. Decyzja: wartością domyślną jest
**„automatycznie"**; ręczne wartości z zakresu zostają jako opcja.
Od 1.0.14 działa jedno wspólne okno pomiaru zmian w bezruchu
(narastanie i regeneracja), wcześniejsze dwa okna scalono.

Wzór:

    okno = zacisk(4 × mediana(odstępy między kolejnymi zmianami poziomu
           z ostatnich 120 s), podłoga 45 s, sufit 120 s)

- Odstępy liczone po parach zdarzeń, których koniec mieści się w
  horyzoncie 120 s; brak takiej pary → podłoga (zachowanie jak przy
  braku danych).

## Jedna definicja postoju (decyzja 2026-12-02, wydanie 1.0.14)

Testy LIVE 1.0.13 wykazały rozjazd definicji „stoję": tempo wykrywało
postój w ≤ 2,5 s (detektor z mediany okna), a kierunek i predykcja
wisiały na zastałym stanie z biegu przez 20–35 s (histereza ruchu
20 s + filtr alfa-beta zasilany wyłącznie zdarzeniami GMCP, z których
pierwszy spadek przychodzi ~10 s po stopie). Decyzja: `PaceTracker`
wystawia jawny stan postoju (ten sam próg co detektor M1, bez górnej
granicy — postój dłuższy niż 15 s to nadal postój, tylko tempo
bieżące wygasło) i stan ten jest jedynym źródłem prawdy dla trybu
predykcji, kierunku oraz widoczności chipa. Reguły:

- Postój + poziom 1–8 → kierunek ▼ (regeneracja, zmierzona ~10 s/
  poziom) od razu po detekcji; wyjątek: poziom wyższy niż na wejściu
  w postój → ▲ (narastanie w bezruchu), nigdy spadek wbrew GMCP.
- Dno (0) i sufit (9) zamykają kierunek jak dotychczas.
- Predykcja przestaje dryfować w górę w momencie detekcji; bez
  zmierzonego tempa regeneracji pokazuje jawny napis
  „regeneracja (brak pomiaru)" zamiast pustki.
- Po > 15 s postoju tempo bieżące wygasa — w chipie segment pokazuje
  „—" zamiast znikać bez słowa.
- Histereza ruchu 20 s i limit próbek tempa (60) stały się stałymi
  wewnętrznymi; z zakładki ustawień wypadły razem z jednym z dwóch
  okien pomiaru bezruchu (został jeden rząd „Pomiar zmian w
  bezruchu": auto/30–120 s).
- Podłoga wygładzania 45 s, podłoga regeneracji 60 s — dotychczasowe
  wartości domyślne, więc przy braku danych plugin zachowuje się jak
  wersja 1.0.5.
- Sufit 120 s = górny kres dotychczasowych zakresów; współczynnik 4
  dobrany symulacyjnie na logach (docs/03).

Wyniki symulacji przejścia z okien stałych 45 s / 60 s na wzór
adaptacyjny (trzy sesje z logów, metryka = udział poprawnie
wskazanego kierunku zmęczenia w bezruchu):

- sesja 1: 62,5% → 72,8%; sesja 2: 70,7% → 73,8%; sesja 3: 64,9% → 70,6%
- bezruchowy czas reakcji na zmianę tempa: +10…14 p.p. poprawy
- opóźnienie wykrycia zmiany kierunku: 1371 ms → 398 ms
- fałszywe alarmy kierunku: bez zmian
- ograniczenie fizyczne: pierwszy tick po zmianie trybu pojawia się
  po ~1,9 s od startu odcinka ruchu (p75 3,2 s) — krócej nie da się
  reagować bez modelowania mechaniki gry, czego plugin nie robi.

Zastrzeżenia pomiarowe: symulacja offline na tych samych logach, które
posłużyły do doboru współczynnika 4 — wyniki traktować jako dowód
sensowności wzoru, nie jako gwarancję zysku w grze; weryfikacja w
testach LIVE (otwarte).

## Kodowanie: gra i serwer = ASCII (decyzja 2026-12-01)

Serwer Arkadii nie wysyła ani nie przyjmuje nic poza zwykłym ASCII.
Konsekwencje dla pluginu:

- Wszystkie parsowane teksty gry (komunikaty ruchu, opisy poziomów,
  blokady) przychodzą bez diakrytyk — plugin dopasowuje wzorce ASCII.
- Plugin mapuje teksty ASCII gry na wyświetlane warianty z pełną
  polską pisownią (skala w docs/03-LOGI.md i docs/07-UI.md).
- Komendy wysyłane do gry wyłącznie ASCII (ArkBieg ich nie wysyła —
  tryb doradczy, docs/06 — ale aliasy/plugin komunikują się z klientem
  po stronie UI, gdzie diakrytyki są dozwolone).
- Wyświetlanie w oknach klienta: pełna polska pisownia z diakrytykami.

Zachowanie klienta Dargoth — ZWERYFIKOWANE w źródłach 2026-12-01:

- `index.html`: `<meta charset="UTF-8"/>` — dokument klienta jest UTF-8.
- Ładowanie pluginu (PluginManager): kod z IndexedDB idzie przez
  `new Blob([code], {type:'application/javascript'})` — Blob koduje
  string jako UTF-8 (brak charset w typie = UTF-8 zgodnie ze spec), a
  dynamiczny import dekoduje UTF-8. Plugin z URL: charset z nagłówka
  HTTP serwera (marketplace serwuje UTF-8).
- Renderowanie komponentów stopki (`renderContent`): HTML-string →
  `element.innerHTML` w dokumencie UTF-8; warianty DOM-node i React
  też przechodzą przez DOM dokumentu UTF-8. Łańcuchy literałów
  pluginu (UTF-16 w pamięci) dojadą do ekranu bez zniekształceń.
- Łącze Latin-1 (bytesToLatin1 w transport.ts) dotyczy WYŁĄCZNIE
  tekstu z serwera na linii telnet/WS — a ten jest ASCII, więc nie
  ma kolizji z warstwą UI.

Wniosek: diakrytyki w komponentach stopki, widżetach i oknach pluginu
są bezpieczne; parsowane teksty gry i tak przychodzą jako ASCII.

## Co GMCP Arkadii ogólnie oferuje (moduły: Core, Char, Room, Objects, Gmcp_msgs, Mail)

- `Core.Ping` — ping dwustronny.
- `Char.Info` — dane postaci (imię, id, rasa, gildie), przy logowaniu.
- `Char.State` — stan postaci, przy zmianie (patrz wyżej).
- `Char.Colors` / `Char.Options` / `Char.Options.Info` — ustawienia.
- `Room.Info` — wyjścia + współrzędne mapy, przy zerknij/spojrz/wejściu.
- `Room.Time` — dzień/noc + pora roku, przy zmianie pory dnia.
- `Objects.Nums` / `Objects.Data` — istoty żywe na lokacji.
- `Gmcp_msgs` — tekst gry kanałowany przez GMCP z typami
  (`room.short`, `prompt`, `combat.*`, `system` itd.). Klient www
  wyświetla WYŁĄCZNIE tekst z gmcp_msgs; surowy telnet jest porzucany.
  Opcja `base64_gmcp_msgs` — klient Dargoth wysyła
  `Core.Options.Set ["base64_gmcp_msgs"]`.

## Znaczenie dla ArkBieg — minimalny zestaw wejść

| Potrzeba | Źródło | Pewność |
|---|---|---|
| Poziom zmęczenia (0–9) | `gmcp.char.state` → `fatigue` | wysoka, specyfikacja + typy |
| Moment wejścia na lokację | `mapMove` + `Date.now()` | wysoka, typy |
| Aktualne tempo nazwane przez grę | parsowanie `gmcp_msg.room.short` / komunikatów ruchu | do weryfikacji z logów |
| Prognoza wyczerpania | ekstrapolacja trendu `fatigue` | wnioskowanie lokalne |

## Ryzyka / niewiadome

1. ~~Granulacja `fatigue` (0–8) vs 10 tekstowych poziomów~~ —
   ROZSTRZYGNIĘTE: 0–9 (logi + klient Delwinga + skrypty tjurczyka,
   docs/04).
2. **`mapMove` a faktyczne wejście na lokację** — ZWERYFIKOWANE w
   źródłach klienta (`PositionTracker.ts`): zdarzenie emituje
   `sendMapMove()` przy każdym umieszczeniu na lokacji (`setMapRoom`,
   `moveBack`, kroki w przód); wycisza je wyłącznie suppress-flag przy
   renderowaniu wyciszonym przez własne skrypty klienta
   (`renderRoomByIdSilently`, `StepShadow`). Dla ruchu gracza = pełny
   sygnał wejścia na lokację. Teleport/dziura: też przechodzi przez
   `setMapRoom`, więc liczy się jako zmiana lokacji — dla tempomatu
   akceptowalne (i tak liczy się tempo z samych wejść).
3. **Czy `Char.State` przychodzi też gdy się NIE zmienia** — specyfikacja
   mówi „przy zmianie stanu", więc brak zdarzenia ≠ brak zmiany; plugin
   musi rozróżniać „stan stabilny" od „brak świeżych danych"
   (np. timeout). Semantyka potwierdzona w źródłach klienta
   (`charStateStore.ts`).

## Tempo ruchu — mediana odstępów mapMove z okna czasowego (od 1.0.10)

Tempo kroku to mediana odstępów między kolejnymi zdarzeniami
`mapMove` z okna 45 s (odstęp liczy się, gdy jego koniec mieści się
w oknie — ta sama semantyka co mediana odstępów ticków w silniku).
Wzorce tekstowe „Ruszasz <tempo> na <dir>." wypadają całkowicie:
diagonale łamały klasyczny wzorzec `[a-z]+` (client/scripts/move.ts łączy
je dywizem `[A-Za-z\-]+`), a tempo z okna czasowego nie zależy od
formy komunikatu wcale. Zapas po przeładowaniu: ostatnia dobra
mediana zapisana per postać (magazyn klienta, klucz „pace").

## Tempo bieżące vs mediana (od 1.0.11)

Dwa odczyty o różnych zadaniach:

- **Bieżące** (stopka i płytka): średnia z ostatnich 3 odstępów,
  gdzie najnowszy to odstęp cząstkowy od ostatniego ruchu — rośnie co
  sekundę, więc przyspieszanie i zwalnianie widać na żywo; ponad 15 s
  bez ruchu = brak tempa. Tylko świeży pomiar z sesji (bez zapasu —
  wyświetlane liczby są zmierzone, nie przenoszone). Od 1.0.13
  stanie ma priorytet: próg z mediana okna 45 s zaciśniętą do
  [1,2 s, 2,5 s] (odporny na wyhamowanie końcówki biegu — wcześniejsza
  średnia z 2 ostatnich odstępów pęczniała do 4+ s), a w biegu działa
  EMA (alfa 0,35) z odstępem cząstkowym jako najświeższą próbką —
  przyspieszanie i zwalnianie widać na żywo, jitter wklejek wygładzony.
- **Mediana** (zakładka Statystyki): spokojny odczyt z okna 45 s z
  liczbą pomiarów — do kalibracji i wiarygodnego odczytu.

## Kierunek z filtra alfa-beta (od 1.0.13)

Kierunek w UI i sygnatura prognozy z filtra alfa-beta (alfa 0.8,
beta 0.4 — Kalman-lite: stan = poziom + szybkość, korekta przy każdym
GMCP, dryf między zdarzeniami): reakcja po 1 przejściu zamiast
wypełniania okna, mniejsze drgania niż reguła pierwszy/ostatni.
Próg stabilności: wolniej niż 1 poziom na 45 s = stabilny. Dno i sufit
skali stabilne jak dotychczas. Zmierzone stałe (okna 45/60 s, AUTO_K)
zostają autorytetem pomiaru — filtr karmi wyłącznie kierunek.

Kierunek zmęczenia na dnie (0) i suficie (9) skali liczony jako stabilny
— wskaźnik znika przy pełnym wypoczęciu z włączoną opcją ukrywania.

## Zablokowane próby ruchu — rozliczanie przez gmcp.room.info (od 1.0.10)

`mapMove` strzela optymistycznie przy wysłaniu komendy — także dla
ruchów zablokowanych (bez zmiany lokacji). Autorytetem jest pakiet
`gmcp.room.info` (tożsamość lokacji ze współrzędnych mapy
`map{x,y,z,domain,id}`): zmiana lokacji potwierdza dokładnie jeden
krok, nadmiar oczekujących prób nad jedną zmianą to ruchy bez skutku;
ta sama lokacja rozlicza wszystkie oczekujące próby jako zablokowane.
Backstop: próba bez żadnej odpowiedzi rozliczana po 5 s z tyknięcia
co 1 s. Wzorzec tekstowy `, lecz …zatrzymują cię.` wypada (nie
łapie wszystkich blokad i dublowałby rozliczanie).

## Pełny dokument GMCP w projekcie

`Specyfikacja GMCP Arkadii.md` w plikach projektu (upload) — źródło
prawdy przy rozbieżnościach. Także:
http://www.gammon.com.au/gmcp (spec ogólna),
`Achaea_GMCP_Spec_20140311.pdf` w plikach projektu.
