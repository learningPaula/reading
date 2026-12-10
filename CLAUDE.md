# Czytam z Sówką
PWA do nauki czytania po polsku dla 5-latka. Specyfikacja: SPEC.md, uzasadnienie: ANALIZA.md, uwagi i decyzje do specyfikacji: docs/UWAGI-DO-SPECYFIKACJI.md, hosting: docs/HOSTING.md.

Zasady:
- Dziecko nie czyta poleceń: każda instrukcja dla dziecka jest audio.
- Uczymy głosek, nie nazw liter. Nigdy nie używaj TTS do pojedynczych głosek.
- Słowa w ćwiczeniach tylko z liter już poznanych (test walidacji curriculum musi przechodzić).
- Brak kar, presji czasu, reklam, linków zewnętrznych, żądań sieciowych w runtime (CSP w buildzie to wymusza).
- Logika w src/engine to czyste funkcje z testami; RNG i data wstrzykiwane.
- Teksty UI tylko w src/content/strings.pl.ts. Nazwa aplikacji i maskotki oraz kolory manifestu (theme, background) tylko w src/config/app.config.ts; paleta interfejsu to zmienne --color-* w src/app/global.css, kolory rysunku sowy w src/ui/Mascot.tsx.
- Przed commitem: npm run lint && npm run typecheck && npm test.

Technicznie:
- Ekrany to stan Reacta (bez routera, ścieżek URL i `history.pushState`), więc GitHub Pages nie potrzebuje przekierowań, a gest „wstecz” na iPadzie nie ma dokąd wrócić.
- `BASE_PATH` ustawia ścieżkę bazową buildu (np. `/czytanie/`); e2e testują build z `/czytanie/` – w testach używaj `page.goto('./')`.
- Odblokowanie audio, `storage.persist()` i `requestFullscreen()` wywołuj synchronicznie w handlerze `click`, przed pierwszym `await`; `requestFullscreen` jako ostatnie (może zużyć aktywację). `screen.orientation.lock()` wywołuj dopiero po wejściu w pełny ekran (Chrome wymaga pełnego ekranu albo zainstalowanej aplikacji z `display: fullscreen`; aktywacji nie wymaga).
- `AudioContext` powstaje wstrzymany (`suspended`) po pierwszym renderze i wyświetleniu ekranu startowego (`prepareAudio()` klatkę po zamontowaniu – sam efekt bywa wykonywany przed malowaniem), żeby dotknięcie wywoływało już tylko `resume()` (pierwsze `new AudioContext()` w Chrome blokuje wątek na ponad 100 ms); nigdy nie twórz go przy ładowaniu modułu – zablokowałoby to pierwsze wyświetlenie ekranu. Przycisk ▶ pojawia się dopiero po `prepareAudio()`, bo dotknięcie widocznego ▶ w trakcie konstruktora czekałoby na jego koniec (ten sam limit 100 ms); pojawia się też po wyjątku w `prepareAudio()` i awaryjnie po 1 s (ukryta strona nie dostaje klatek). Dotknięcie pustego jeszcze miejsca na ▶ w trakcie konstruktora Chromium dostarcza dopiero po nim i uruchamia ono świeży ▶ z opóźnieniem – świadomie, bo zgubione dotknięcie byłoby gorsze. Miejsce na ▶ jest zarezerwowane, więc nic się nie przesuwa; gdy kontekst już istnieje (`isAudioPrepared()`, np. po powrocie z panelu rodzica), ▶ jest od razu, bez animacji. Błąd konstruktora `AudioContext` traktujemy jak brak Web Audio (stan `unsupported`, bez ponawiania do restartu aplikacji) – `getAudioContext()` nigdy nie rzuca.
- Wizualna reakcja na dotknięcie nigdy nie czeka na audio: ustawiaj ją jako pierwszą instrukcję handlera, żeby żaden późniejszy błąd jej nie zatrzymał.
- Pełny ekran (Fullscreen API) tylko na Androidzie; na iPadzie nigdy. Wykrywanie instalacji: `getDisplayMode()` (uwzględnia `display-mode: fullscreen`).
- Na iPadzie nie da się zablokować orientacji: nakładka „obróć tablet” zostaje zawsze.
- Żadnych przycisków w lewym górnym rogu (kontrolki okna iPadOS 26) i min. `max(env(safe-area-inset-top), 24px)` od górnej krawędzi.
- Ekran otwierany przytrzymaniem kłódki (panel rodzica, bramka z Etapu 7) nie ma kontrolek pod kłódką.
- Service worker w trybie `prompt`: nowa wersja aktywuje się po „Zainstaluj aktualizację” w panelu rodzica albo sama przy następnym uruchomieniu, gdy wszystkie okna aplikacji zostały zamknięte – nigdy w trakcie działania. Migracje danych i przywracanie sesji muszą obsłużyć zmianę wersji przy starcie. Nigdy nie zmieniaj nazwy `sw.js`.
- Prekeszowanie: lista w `workbox.globPatterns` (jedyne źródło). Nowe typy plików (np. mp3 w Etapie 3) dopisz tam; pliki > 2 MiB wymagają `maximumFileSizeToCacheInBytes`.
- Czcionka: tylko podzbiory latin + latin-ext Andiki (`src/app/fonts.css`); teksty w treściach w NFC.
- TypeScript zostaje na 6.0.x (TS 7 nie ma API dla typescript-eslint). Wersje zależności przypięte dokładnie.
- Komendy: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run check` (lint + typy + testy + build + budżet rozmiaru).
