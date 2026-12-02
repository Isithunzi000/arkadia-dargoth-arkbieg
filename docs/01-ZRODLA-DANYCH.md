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
  z detektora postoju trackera tempa (próg 1,2 s albo 2 × mediana,
  bez limitu z góry — decyzja poniżej; od 1.0.15), nie z histerezy
  ruchu: reakcja na postój w całym UI rzędu 1,5 s po biegu zamiast
  20 s. W trybie stacjonarnym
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
    Uczciwie: przy realnych tempach biegu 4 × mediana daje 2–4 s,
    więc podłoga 45 s wygrywa zawsze — „auto" jest w praktyce stałym
    oknem 45 s, adaptacja zachodziłaby dopiero przy tempach powyżej
    ~11 s/krok (poza zasięgiem ruchu). Zachowanie bez widocznego
    defektu, więc UI zostaje bez zmian.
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

## Jedna definicja postoju (decyzja 2026-12-02, wydanie 1.0.14; próg i stan ulepszone w 1.0.15)

Testy LIVE 1.0.13 wykazały rozjazd definicji „stoję": tempo wykrywało
postój w ≤ 2,5 s (detektor z mediany okna), a kierunek i predykcja
wisiały na zastałym stanie z biegu przez 20–35 s (histereza ruchu
20 s + filtr alfa-beta zasilany wyłącznie zdarzeniami GMCP, z których
pierwszy spadek przychodzi ~10 s po stopie). Decyzja: `PaceTracker`
wystawia jawny stan postoju i stan ten jest jedynym źródłem prawdy
dla trybu predykcji, kierunku oraz widoczności tempa. Reguły:

- **Próg (od 1.0.15):** 1,2 s albo 2 × mediana odstępów z okna 45 s —
  co dłuższe, **bez limitu z góry**. Górne cięcie z 1.0.14 (2,5 s)
  psuło wolne chodzenie: krok co 2–3 s przekraczał próg i plugin
  uznawał chód za postój. Bez sufitu próg to zawsze 2 × własny krok,
  więc równy chód nigdy nie zostaje uznany za postój; reakcja po
  biegu ~1,4 s, po chodzie 3 s — po 6 s (uczciwa cena poprawności).
- **Wejście zegarowe, wyjście zmierzone (od 1.0.15):** stan wchodzi,
  gdy zegar od ostatniego kroku przekroczy próg; wychodzi dopiero,
  gdy zakończy się odstęp poniżej 0,75 × próg — pojedynczy krok
  przesunięcia w trakcie stania (grabienie, czytanie tabliczki) nie
  kończy postoju. Koszt: po szczerym wznowieniu tempo wraca po
  2 krokach, nie po 1 (pierwszy odstęp zawiera czas stania i tak
  jest pomijany w EMA).
- Postój + poziom 1–9 → kierunek ▼ (regeneracja, zmierzona ~10 s/
  poziom) od razu po detekcji — także z 9/9, bo z poziomu blokady
  spadek jest jedynym możliwym kierunkiem; wyjątek: poziom wyższy niż
  na wejściu w postój → ▲ (narastanie w bezruchu — walka, zioło,
  choroba), nawet do 9/9, nigdy spadek wbrew GMCP.
- Dno (0) zamyka kierunek zawsze (z 0/9 spadek niemożliwy); sufit (9)
  zamyka kierunek wyłącznie w ruchu — w postoju z 9/9 kierunek to ▼.
- Wyjście z postoju zeruje filtr poziomu (od 1.0.20 przy każdym
  wyjściu, wcześniej tylko po postoju dłuższym niż 10 s): ujemna
  stawka z fazy regeneracji nie przecieka do fazy biegu (koniec
  fałszywego „w pełni wypoczęty za X" w pierwszych sekundach biegu
  i końca wektora w złą stronę po krótkim postoju). Od 1.0.21 wyjście
  zakłada dodatkowo wzrost — ruszenie = zmęczenie: kierunek ▲ i
  predykcja pojawiają się od razu po wznowieniu, zanim filtr dostanie
  pierwszy impuls GMCP (składowe wektora ruchu — średnia poziomów/
  lokację z sesji i tempo kroku z zapisu co 60 s — i tak przeżywają
  postój, a zamrożony był wyłącznie kierunek). Założenie zdejmuje
  wyłącznie decydujący pomiar: pierwszy odczyt GMCP prostuje kierunek
  w obie strony (spadek regeneracji dobiegającej tuż po starcie
  wygrywa z założeniem), sufit 9/9 zamyka założenie, dno 0/9 = stabilny.
  Spadek w ruchu pozostaje pokazywany po potwierdzeniu GMCP
  (regeneracja może przewyższać przyrost z chodu).
- Predykcja przestaje dryfować w górę w momencie detekcji; bez
  zmierzonego tempa regeneracji pokazuje jawny napis
  „regeneracja (brak pomiaru)" zamiast pustki.
- Tempo bieżące gaśnie w chipie od wejścia w postój (jawne „—");
  limit 15 s zostaje jako niedosiężna gałąź zabezpieczająca.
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

- **Bieżące** (stopka i płytka): w biegu EMA (alfa 0,35) z odstępem
  cząstkowym jako najświeższą próbką — przyspieszanie i zwalnianie
  widać na żywo, jitter wklejek wygładzony; w postoju brak tempa
  (jawne „—") od momentu detekcji — postój nie ma „tempa na krok",
  a odliczanie sekund na krok pokazywane przed 1.0.15 czytało się
  jak usterka. Tylko świeży pomiar z sesji (bez zapasu —
  wyświetlane liczby są zmierzone, nie przenoszone). Odstępy
  zakwalifikowane jako postój nie aktualizują EMA — po wznowieniu
  biegu tempo pokazuje poziom sprzed postoju i zbiega do
  rzeczywistego w 1–2 krokach (przed 1.0.15 pojedynczy długi postój
  zniekształcał odczyt przez ~6–7 kroków). Pierwszy odstęp sesji
  ziarnkuje EMA zawsze — bez oszacowania tempa każdy odstęp jest
  najlepszą dostępną próbką.
- **Mediana** (zakładka Statystyki): spokojny odczyt z okna 45 s z
  liczbą pomiarów — do kalibracji i wiarygodnego odczytu. Odstępy
  postoju (powyżej 2 × mediany surowej) odpadają z mediany i liczby
  próbek — bez tego częste zatrzymywanie unosiłoby medianę i
  luzowałoby próg postoju.

## Kierunek z filtra alfa-beta (od 1.0.13)

Kierunek w UI i sygnatura prognozy z filtra alfa-beta (alfa 0.8,
beta 0.4 — Kalman-lite: stan = poziom + szybkość, korekta przy każdym
GMCP, dryf między zdarzeniami): reakcja po 1 przejściu zamiast
wypełniania okna, mniejsze drgania niż reguła pierwszy/ostatni.
Próg stabilności: wolniej niż 1 poziom na 45 s = stabilny. Dno skali
(0/9) stabilne jak dotychczas; sufit (9/9) stabilny w ruchu. Od 1.0.16
filtr zeruje szybkość przy wyjściu z postoju, od 1.0.20 przy każdym
wyjściu (wcześniej tylko po postoju dłuższym niż 10 s) — stawka z fazy
regeneracji nie wchodzi do fazy biegu (szczegóły w rozdziale o postoju).
Od 1.0.20 dt korekty ma górny limit 10 s: zdarzenia GMCP w biegu
przychodzą niemal wyłącznie przy zmianach poziomu, więc surowy dt
równa się całemu odstępowi między wzrostami i rozcieńczał impuls
stawki (0,4/dt) poniżej progu kierunku — po wznowieniu biegu kierunek
pojawiał się dopiero po kilku wzrostach, przy tempie wolniejszym niż
1 poziom/45 s nigdy, a zdarzenia w tej samej milisekundzie traciły
impuls całkowicie. Limit dt przywraca deklarowaną reakcję po 1
przejściu. Zmierzone stałe (okna 45/60 s, AUTO_K)
zostają autorytetem pomiaru — filtr karmi wyłącznie kierunek.

Kierunek zmęczenia na dnie (0) i suficie (9) skali liczony jako stabilny
— wskaźnik znika przy pełnym wypoczęciu z włączoną opcją ukrywania.

## Zablokowane próby ruchu — licznik wycofany w 1.0.17

Pomiar z 2026-12-02 (ta sama trasa, 18 lokacji, wersje 1.0.16 i
1.0.17): `mapMove` raportuje 18/18 kroków niezależnie od tempa i
terenu, a klucz `map` pakietu `gmcp.room.info` pojawia się tylko w
~7/18 lokacji — i to deterministycznie dla danego terenu (identyczne
11 lokacji bez klucza w obu wersjach, przy zupełnie różnych tempach).
Wniosek: pokrycie `gmcp.room.info` zależy wyłącznie od terenu, nie od
szybkości biegu, i nie osiąga 100% w żadnym warunkach. Licznik
„Zablokowane próby ruchu" zawyżał wynik od 1.0.10 w terenach bez
klucza `map` i został wycofany — zostaje jedynie wiarygodny licznik
„Blokady ruchu (9/9)" (wejścia na poziom 9). „Pokonane lokacje" to
licznik zgłoszeń `mapMove`, nie licznik potwierdzonych wejść.
Autorytetem ruchu jest wyłącznie `mapMove` — jedyne zdarzenie klienta
zgłaszające każdą próbę ruchu; pewność „próba wysłana" = 100%, pewność
„krok udany" nie jest osiągalna z żadnego sygnału klienta.

## Pełny dokument GMCP w projekcie

`Specyfikacja GMCP Arkadii.md` w plikach projektu (upload) — źródło
prawdy przy rozbieżnościach. Także:
http://www.gammon.com.au/gmcp (spec ogólna),
`Achaea_GMCP_Spec_20140311.pdf` w plikach projektu.
