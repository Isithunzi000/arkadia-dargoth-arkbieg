# ArkBieg — Adaptacyjny System Wspomagania Biegu

Plugin dla klienta Dargoth. Obserwuje poziom zmęczenia postaci (GMCP)
oraz tempo poruszania się i pokazuje trend wraz z prognozą: za ile
lokacji lub czasu, przy obecnym tempie, nastąpi pełne wyczerpanie.
Plugin jest wyłącznie doradczy — nie wysyła żadnych komend do gry.

Alias w grze: `/arkbieg` (okno ustawień i statystyk).

## Instalacja

1. W kliencie Dargoth otwórz menu i kliknij **Wtyczki**
2. Przejdź na kartę **Katalog**, znajdź **ArkBieg** i kliknij **Zainstaluj**
3. Gotowe — aktualizacje przychodzą automatycznie z katalogu

## Funkcje

- **Chip w stopce klienta** — ciągły wskaźnik: aktualny poziom, trend,
  prognoza czasowa (w bezruchu) lub czasowa i liczbowa (w ruchu).
  Kliknięcie otwiera okno ustawień.
- **Okno `/arkbieg`** — dwie zakładki: Ustawienia (próg ostrzeżenia,
  zasięg predykcji, okna histerezy i wygładzania, widoczność widżetu)
  i Statystyki (agregaty sesji: pokonane lokacje, czas w ruchu
  i bezruchu, histogram poziomów zmęczenia, blokady).
- **Opcjonalny widżet** — pływający pasek segmentów czasowych
  (ostatnie 10 minut) pokazujący przebieg poziomu zmęczenia.
- **Zapis per postać** — ustawienia i zmierzone tempo kroku trzymane
  w magazynie postaci klienta; statystyki sesji w pamięci, zerowane
  przy zmianie postaci.

Plugin nie duplikuje wbudowanego wskaźnika zmęczenia klienta (gem ZM)
— niesie wyłącznie warstwę doradczą: trend, prognozę i licznik
regeneracji.

## Zgodność z regulaminem

Plugin jest w 100% pasywny: obserwuje dane GMCP i komunikaty gry,
wyświetla wskazówki w interfejsie klienta, nigdy nie steruje postacią
i nie wysyła komend. Szczegółowa analiza: `docs/06-ZGODNOSC-REGULAMIN.md`.

## Jak działa

1. Zdarzenia `gmcp.char.state` dostarczają poziom zmęczenia (0–9);
   każda zmiana to tick pętli.
2. Zdarzenia wejścia na lokację (`mapMove`) mierzą tempo kroku.
3. Predykcja: w ruchu — liczba lokacji do wybranego poziomu;
   w bezruchu — czas; przy spadku poziomu — licznik do pełnej
   regeneracji. Parametry okien kalibrowane empirycznie na logach
   rozgrywki.

Plugin nie modeluje terenu, pogody ani ekwipunku — wszystkie czynniki
są widoczne wprost w obserwowanym poziomie zmęczenia.

## Licencja

GNU Affero General Public License v3 — plik `LICENSE`.
