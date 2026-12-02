# Regeneracja zmęczenia — analiza (2026-12-01)

Pytanie użytkownika: czy siedzenie (na ziemi — pled/płaszcz, lub na
czymś — stołek, beczka) regeneruje zmęczenie szybciej niż stanie?

## Co udało się ustalić z logów (576 sesji)

### Regeneracja stojąc — twardy punkt odniesienia

Pary kolejnych zmian poziomu zmęczenia w spoczynku (tysiące próbek,
wszystkie poziomy 1–9): **mediana ~10 s na poziom**, równomiernie na
całej skali. To punkt odniesienia dla wszystkich porównań.

Typowy epizod po sprincie: strome zejście ~10 s/poziom z oscylacją na
progu (krótkie pary w górę–w dół, np. 6→7→6 w ~8 s). Oscylacja progu
jest normą, nie błędem pomiaru.

### Siedzenie na meblach (karczma: stoły, ławy, krzesła)

65 epizodów odpoczynku z siedzeniem na meblach: nie widać
przyspieszenia w samych logach (rozkłady czasów jak przy staniu, n
małe). Uwaga metodologiczna: gracz siada w karczmie zwykle JUŻ
wypoczęty, więc dane częściowo cenzurowane — brak zmian poziomu = brak
pary pomiarowej. **Rozstrzygnięte testem w grze niżej: meble DAJĄ
`+siedzenie` — ta analiza była zbyt słaba mocą, by to wykazać.**

### Siedzenie na ziemi (pled/płaszcz)

**Za mało danych, żeby potwierdzić lub obalić.** Tylko 4 epizody
odpoczynku z siedzeniem na ziemi podczas zmian poziomu zmęczenia
(próbki pojedyncze). Ten gracz prawie nie używa pledu w trakcie
regeneracji — to nie jest jego zwyczaj, więc logi tego nie rejestrują.

## Weryfikacja bezpośrednia w grze (gotowa ścieżka)

Gra ma komendę diagnostyczną — potwierdzone w logach (8 użyć):

```
opcje modyfikatory wlacz    (raz, na stałe)
regeneracja
Tempo regeneracji:
    kondycji - ...
    zmeczenia - w normie            ( -glod, -pragnienie )
    sil mentalnych - ...
```

Modyfikatory wypisują się w nawiasach przy włączonej opcji
(potwierdzone: `+glod`, `+upicie`, `-upenie`). **Test użytkownika:**
wpisać `regeneracja` stojąc, potem `usiadz` (na pledzie/płaszczu) i
znów `regeneracja` — jeśli pozycja ma znaczenie, pojawi się wpis typu
`+siedzenie` / zmiana poziomu tempa. To jednoznaczna odpowiedź w 30
sekund, bezpośrednio z silnika gry.

Wiki Arkadii (artykuły „Zmęczenie" i „Regeneracja") potwierdza, że
tempo regeneracji modyfikują zioła, ubrania, jedzenie i picie — ale
nie wymienia pozycji wprost. Wniosek: mechanika modyfikatorów istnieje
na pewno; wpływ siedzenia — **niepotwierdzony, do sprawdzenia komendą**.

## POTWIERDZENIE BEZPOŚREDNIE (2026-12-01, test w grze)

Test użytkownika — stojąc vs siedząc na pledzie na ziemi
(`rozloz pled` + `usiadz na pledzie`), z włączonymi modyfikatorami:

```
stojąc:   zmeczenia - w normie
siedząc:  zmeczenia - przyspieszone             ( +siedzenie )
```

**Siedzenie daje modyfikator `+siedzenie` — o jeden poziom w górę
skali tempa regeneracji („w normie" → „przyspieszone").** Kondycja
i siły mentalne bez zmian, więc efekt jest czysto od pozycji.

Dane operacyjne:
- Komunikaty gry (stałe wzorce do parsowania): `Rozkladasz na ziemi
  <przedmiot>.`, `Siadasz na <przedmiocie>.`, `wstajesz z X / od X`.
- Zakres: potwierdzone dla siedzenia NA ZIEMI (pled) ORAZ NA MEBLACH
  (stół — test 2026-12-01: `usiadz przy dlugim stoliku` → `zmeczenia -
  przyspieszone ( +siedzenie )`). Wniosek: modyfikator zależy od
  pozycji siedzącej jako takiej, nie od podłoża. Komunikat wyboru:
  `Gdzie chcesz usiasc? ...` (listuje dostępne), bindy wskazują.
- Regeneracja stojąc ~10 s/poziom (z logów); siedząc — przyspieszone,
  rząd wielkości do zmierzenia empirycznie przez plugin (filozofia
  tempomatu: pętla sama zmierzy bieżący spadek).

## Implikacje dla ArkBieg (filozofia tempomatu bez zmian)

- Nawet jeśli siedzenie daje bonus, **plugin nie musi go modelować** —
  pętla empiryczna zmierzy bieżący spadek poziomu i go wykorzysta.
  Siedzący gracz po prostu zobaczy szybszy „czas do pełnego
  wypoczęcia".
- Opcjonalnie (później, po potwierdzeniu): wykrywanie komunikatów
  `siadasz/wstajesz` i `Rozkladasz na ziemi` jako kontekstu UI
  („regeneracja: siedząc") — dane z logów: komunikaty mają stałe
  wzorce (`siadasz na X`, `wstajesz z X / od X`, `Rozkladasz na ziemi
  X`).
- Komenda `regeneracja` to ciekawy KANAŁ DIAGNOSTYCZNY: jej output
  pokazuje modyfikatory prosto z silnika — plugin mógłby ją odpytywać
  (np. na żądanie z aliasu) i pokazywać modyfikatory bez modelowania.
  Decyzja na później.

## Zapamiętana stawka narastania w bezruchu (1.0.19)

Ten sam mechanizm co przy regeneracji, dla wzrostu poziomu stojąc
(walka, zioła, choroby): ostatnia zmierzona mediana (w RAM) służy jako
zapas przez **5 minut**, gdy okno pomiarowe jest puste (długi bieg
wymazał odstępy bezruchowe). Świeży pomiar zawsze nadpisuje zapas,
wygaśnięcie daje „brak pomiaru", zmiana postaci czyści zapas.
Wektora wzrostu w ruchu to nie dotyczy — tam poziomy na lokację są
średnią z całej sesji, a tempo kroku ma własny zapisany zapas.

## Zapamiętana stawka regeneracji (1.0.18)

Przywrócony pomiar nie startuje od zera. Silnik zapamiętuje ostatnią
zmierzoną medianę (w RAM) wraz z chwilą pomiaru:

- Puste okno pomiarowe (krótki bieg po regeneracji) + ostatni pomiar
  młodszy niż **5 minut** → prognoza korzysta z zapamiętanej stawki.
- Świeży pomiar zawsze nadpisuje zapamiętaną stawkę.
- Zapamiętana stawka wygasa po 5 minutach bez pomiaru → „regeneracja
  (brak pomiaru)" aż do pierwszego spadku poziomu.
- Zmiana postaci (`reset()`) czyści zapamiętaną stawkę.
- Wyłącznie RAM — brak zapisu w pamięci trwałej.

## Wynik analizy — uczciwe podsumowanie

| Hipoteza | Stan |
|---|---|
| Regeneracja stojąc ~10 s/poziom | potwierdzone mocno (tysiące próbek) |
| Ziemia/pled przyspiesza | POTWIERDZONE testem: `+siedzenie`, „w normie" → „przyspieszone" |
| Meble przyspieszają | POTWIERDZONE testem: stół daje ten sam `+siedzenie` |
