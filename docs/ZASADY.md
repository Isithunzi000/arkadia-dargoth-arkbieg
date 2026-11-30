# Zasady repozytorium ArkBieg

Reguły obowiązujące we wszystkich sesjach. Przy rozbieżnościach
wygrywają z każdym innym zwyczajem.

## Anonimowość i dane wrażliwe (zasada nadrzędna)

Repo jest prywatne, ale utrzymywane w standardzie publicznym:
musi dać się je upublicznić jednym kliknięciem bez żadnych zmian.

- **Zakaz imion i nicków postaci graczy** (własnych i cudzych) —
  w kodzie, dokumentacji, logach, testach, fixture'ach, komunikatach
  commitów i opisach wydań. Dane z logów sesji przed wniesieniem do
  repo są anonimizowane: imiona zastępujemy etykietami typu
  `<postać>`, `<towarzysz-1>`.
- **Zakaz danych kontowych i sekretów**: tokeny API, hasła, adresy
  e-mail, identyfikatory sesji z logów, cokolwiek pozwalające
  powiązać repo z konkretnym kontem gry.
- Nick GitHub (`Isithunzi000`) jako autor pluginu w `plugin.json`
  jest dopuszczalny — to publiczna etykieta katalogu pluginów,
  obecna we wszystkich pluginach projektu.
- Strażnik: `scripts/check-anon.mjs` uruchamiany w CI na każdym
  pushu. Imiona postaci blokowane są przez solone skróty SHA-256 —
  sam skrypt nie zawiera danych wrażliwych, więc jest skanowany razem
  z resztą repo i stanowi jedyny źródło prawdy listy.

## Zgodność z regulaminem Arkadii

- Plugin jest wyłącznie doradczy — nigdy nie wysyła komend w
  zastępstwie gracza (pełna treść: docs/06-ZGODNOSC-REGULAMIN.md).
  Każde odejście od tej zasady wymaga jawnej decyzji właściciela
  po weryfikacji regulaminu.

## Praca nad kodem (do uzupełnienia przy starcie implementacji)

- Test na nowe zachowanie najpierw, sprawdzany lokalnie, że pada na
  starym kodzie; test i poprawka w jednym commicie.
- CI widzi wyłącznie zielone przebiegi; czerwony CI = regresja albo
  awaria infrastruktury, nigdy element planu. Fix-forward, bez
  wymuszonych pushy.

## Dokumentacja

- Wszystkie ustalenia trafiają do `docs/` na bieżąco — kontekst
  rozmowy jest niewiarygodny, repo jest źródłem prawdy.
- Język polski, rzeczowy opis; zakaz wulgaryzmów i żargonu
  procesowego.
