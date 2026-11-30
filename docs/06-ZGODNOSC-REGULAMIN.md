# Zgodność z regulaminem Arkadii — ograniczenia projektowe

> Źródło: „Zasady Arkadii", ArkadiaWiki
> (https://wikipedia.arkadia.rpg.pl/view/Zasady_Arkadii), stan na
> 2026-12-01. Przy zmianach regulaminu ten dokument aktualizujemy.

## Kluczowa zasada (cytat)

> „Arkadia przeznaczona jest dla ludzi, nie botów. Gracz musi mieć
> pełną świadomość faktu wysłania oraz dokładnej treści każdej
> wykonanej na mudzie komendy. Arkadia udostępnia komendy, które
> pozwalają na pewną automatyzację gry (takie jak 'wykonaj' czy
> 'idz'), ale mogą być one używane tylko pod kontrolą i przy pełnej
> świadomości gracza."

## Konsekwencje dla ArkBieg (decyzje nadrzędne)

1. **AUTO-STEER WYKLUCZONY.** Plugin NIGDY nie wysyła komend ruchu
   ani żadnych innych komend w zastępstwie gracza. Żadnego
   samodzielnego wysyłania kierunków, żadnego modulowania kadencji
   komend, żadnego „auto-zwolnij". Otwarte pytanie z 00-USTALENIA.md
   rozstrzygnięte: **wyłącznie tryb doradczy**.
2. **Wskazówki = informacja, nie akcja.** Plugin pokazuje: aktualny
   trend zmęczenia i prognozę („przy tym tempie stopper za ~X lokacji
   / ~Y sekund"). Rekomendacje kierunkowe („zwolnij do marszu")
   wycofane z UI decyzją 2026-12-01 — gracz widzi liczby i sam
   decyduje. Decyzję i każdą komendę wydaje gracz świadomie.
3. **Bindi jednej świadomej komendy dopuszczalne** — jak w każdym
   kliencie (klawisz → jedna komenda, gracz wciska świadomie).
   Precedens: opis pluginu truwer („wszystkie komendy wysyłane
   świadomie przez gracza, bez automatyki").
4. **Brak cyklicznego odpytywania gry bez udziału gracza** — komenda
   `regeneracja` może być wysłana wyłącznie na jawne żądanie gracza
   (np. klawisz/alias), nigdy automatycznie w tle.
5. **Pomiar i UI wolne.** Obserwacja GMCP i wyświetlanie liczników
   nie są komendami — dozwolone. Plugin nie wpływa na świat gry.

## Granice projektowe w jednym zdaniu

ArkBieg jest wyłącznie **dashboardem decyzyjnym**: czyta sygnały,
liczy trendy, pokazuje prognozy — a gracz pozostaje jedynym
autorem każdej komendy.
