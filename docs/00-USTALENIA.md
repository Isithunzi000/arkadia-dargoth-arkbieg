# ArkBieg — ustalenia koncepcyjne

> Dokument roboczy. Każda nowa ustalona decyzja ląduje tutaj lub w
> dokumencie tematycznym, żeby utrata kontekstu rozmowy nic nie zabiła.
> Datą bieżącego etapu analiz jest 2026-12-01.

## Cel produktu

Plugin do klienta Dargoth / Arkadia WWW: adaptacyjny system wspomagania
biegania („tempomat zmęczenia"). Zastępuje power-graczową wiedzę
doświadczalną pętlą sprzężenia zwrotnego.

## Fundamentalna decyzja architektoniczna (2026-12-01)

**Zero modelowania kontekstu gry.** Plugin NIE parsuje i NIE modeluje:
terenu, pory roku, pogody, obciążenia ekwipunku, cech postaci, broni,
głodu itd. Wszystkie te czynniki Arkadia i tak sumuje własną matematyką
do jednej obserwowalnej wielkości — **poziomu zmęczenia**. Plugin patrzy
wyłącznie na:

1. **czas i fakt zmiany lokacji** (prędkość poruszania się),
2. **poziom zmęczenia i jego trend w czasie** (rośnie / stoi / maleje).

Na tej podstawie prognozuje *za ile lokacji (czasu) przy obecnym tempie
nastąpi pełne wyczerpanie* i pokazuje trend. Rekomendacje kierunkowe
(„zwolnij" itp.) wycofane z UI decyzją 2026-12-01 — gracz widzi liczby
i sam decyduje. Tempomat, nie kalkulator — zmiana terenu czy pory roku
pod spodem natychmiast widać w delcie zmęczenia.

## Poziomy stanów (komunikaty tekstowe gry, potwierdzone przez grę 2026-12-01)

### Zmęczenie (10 poziomów tekstowych)

1. w pelni wypoczety
2. wypoczety
3. troche zmeczony
4. zmeczony
5. bardzo zmeczony
6. nieco wyczerpany
7. wyczerpany
8. bardzo wyczerpany
9. wycienczony
10. calkowicie wycienczony

**Uwaga rozbieżność:** GMCP `Char.State.fatigue` deklaruje zakres
INTEGER 0–8 (9 wartości), a tekstowych poziomów jest 10. Do ustalenia
z logów, które dwa poziomy tekstowe mapują się na tę samą wartość
GMCP (hipoteza: dwa najwyższe albo dwa najniższe — zweryfikować
empirycznie z logów sesji).

### Kondycja (7 poziomów)

ledwo zywy, ciezko ranny, w zlej kondycji, ranny, lekko ranny,
w dobrym stanie, w swietnej kondycji.

GMCP `Char.State.hp`: INTEGER 0–6 (7 wartości) — zgodność 1:1.

### Szybkość w walce (10 poziomów)

niezwykle spowolniona … nieznacznie spowolniona, nieznacznie
przyspieszona … niezwykle przyspieszona.

### Tempo regeneracji (17 poziomów)

prawie nieodczuwalne … w normie … blyskawiczne.

### Przeciążenie (6 poziomów)

od „ciezar twego ekwipunku wadzi ci troche" po „twoj ekwipunek prawie
przygniata cie do ziemi". GMCP `Char.State.encumbrance`: 0–5 (6
wartości) — zgodność 1:1.

## Otwarte pytania do ustalenia przed kodowaniem

1. ~~Czy plugin tylko doradza, czy też sam zmienia tempo komendą?~~
   **ROZSTRZYGNIĘTE 2026-12-01: wyłącznie doradztwo.** Zasady
   Arkadii wymagają pełnej świadomości każdej komendy — auto-steer
   jest wykluczony (szczegóły: 06-ZGODNOSC-REGULAMIN.md).
2. **Forma UI**: osobne okno / widżet stopki / pasek statusu?
3. **Klasy tempa gry**: jakie komendy i jakie nazwy tempa istnieją
   (spacer, marsz, bieg, szybki bieg…) — do weryfikacji z logów.
4. **Prognoza**: liczona po lokacjach, po czasie, czy oba liczniki.
5. **Dyskretność danych**: `fatigue` 0–8 (co ok. 11–12% każdy stopień).
   Trend będzie schodkowy — trzeba ustalić, po ilu lokacjach bez zmiany
   uznajemy stan za „stabilny" (nie „brak danych").

## Zasady pracy nad tym repozytorium

- Na razie wyłącznie analizy i planowanie — kodowanie dopiero po
  jawnym zielonym świetle.
- Wszystkie wnioski lądują na bieżąco w `docs/`.
- Docelowo red→green: test pisany najpierw, weryfikowany lokalnie
  (nigdy przez CI), implementacja po nim.
- Repo prywatne, ale wszystko robione pod standard publiczny:
  bez wulgaryzmów, bez danych wrażliwych, język polski, commity
  rzeczowe.
