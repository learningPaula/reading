# Czytam z Sówką
PWA do nauki czytania po polsku dla 5-latka. Specyfikacja: SPEC.md, uzasadnienie: ANALIZA.md, uwagi i decyzje do specyfikacji: docs/UWAGI-DO-SPECYFIKACJI.md, hosting: docs/HOSTING.md.

Zasady:
- Dziecko nie czyta poleceń: każda instrukcja dla dziecka jest audio.
- Uczymy głosek, nie nazw liter. Nigdy nie używaj TTS do pojedynczych głosek.
- Napis dla dziecka (słowo, kafelek, dystraktor) tylko z grafemów, które już poznało (13.4). Grafem to litera albo dwuznak (SZ, CZ, RZ, CH, DZ…; G1): dziel tekst `toGraphemes()`, sprawdzaj `decodingViolations()` (src/content/graphemes.ts), które odrzuca też miękkie „i” (S, Z, C, N, DZ przed I; spółgłoska + I + samogłoska; G2). Pilnują tego testy curriculum i test właściwości w tests/simulation/.
- Słowa `cue` (E0, E1, E3) są tylko słyszane i na obrazku – nigdy nie wyświetlaj ich tekstu. Wyświetlane są tylko litery, sylaby i słowa `reading` (G3).
- Leitner (G5): o zmianie pudełka decyduje pierwsza oceniona odpowiedź dnia. Pudełko rośnie najwyżej raz dziennie, o 1, tylko za poprawną odpowiedź w zadaniu zaplanowanym; późniejsze odpowiedzi i wypełniacze mogą je tylko obniżyć. Stanu (`new`/`learning`/`mastered`) nie zapisuj – wyliczaj go.
- Polecenie dla dziecka to sekwencja kluczy audio (G19), np. [`phr:gdzie_jest`, `ph:m`]: głoska zawsze z nagrania rodzica, fraza z pliku. Teksty fraz są w src/content/phrases.ts, nie w strings.pl.ts: dziecko ich nie widzi, a skrypt Node z Etapu 3 czyta je bez importów aplikacji. Każdy tekst przechodzi `phraseTextViolations()`.
- Brak kar, presji czasu, reklam, linków zewnętrznych, żądań sieciowych w runtime (CSP w buildzie to wymusza).
- src/engine to czyste funkcje z testami: bez `Date.now()`, `Math.random()`, IndexedDB i audio, bez zmieniania argumentów; dzień (`YYYY-MM-DD`), czas i ziarno RNG są wstrzykiwane. Wszystkie liczby programu w jednym obiekcie `DEFAULT_ENGINE_PARAMS` (src/engine/params.ts); po zmianie liczb albo programu (src/content/curriculum.ts) uruchom symulację 30 dni (`npm run simulate`).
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
- Dane tylko przez repozytorium z src/storage (idb + IndexedDB); silnik dostaje migawkę i zwraca zmiany, a `commit()` zapisuje je w jednej transakcji.
- Nagrania jako `ArrayBuffer` + `mimeType`, nigdy `Blob` (WebKit gubi Bloby w IndexedDB, WebKit 235687). `Blob` zamieniaj (`await blob.arrayBuffer()`) przed otwarciem transakcji.
- W transakcji i w kroku migracji czekaj (`await`) tylko na żądania IndexedDB tej transakcji – nigdy na timer, `fetch` ani `blob.arrayBuffer()`, bo transakcja zatwierdzi się w połowie. Wszystkie zapisy wydaj przed pierwszym `await`; gdy `put()` rzuci synchronicznie, wywołaj `tx.abort()`.
- Utracone połączenie (`InvalidStateError`, `UnknownError` – iPadOS po powrocie z tła): zamknij, otwórz ponownie raz i powtórz operację raz; `QuotaExceededError` nigdy nie powtarzaj. Klucze deterministyczne i `put` (nie `add`), więc powtórka jest idempotentna. Błędy rozpoznawaj po `error.name`, nie przez `instanceof`.
- Schemat bazy: kroki w src/storage/migrations.ts tylko dopisuj (wydanego kroku nie zmieniaj); nowa wersja = nowy krok + pełny, zamrożony typ `AppDbV<N>` w src/storage/schema.ts + test z poprzedniej wersji. Nazwy bazy (`czytam-z-sowka`) nie zmieniaj. Po `versionchange` (nowsza wersja w innym oknie) połączenie się zamyka, a stan to `outdated`.
- Testy bazy: `// @vitest-environment node`, `import 'fake-indexeddb/auto'` i nowy `IDBFactory` przed każdym testem (w jsdom `ArrayBuffer`, `Blob` i `DOMException` pochodzą z innego realm).
- TypeScript zostaje na 6.0.x (TS 7 nie ma API dla typescript-eslint). Wersje zależności przypięte dokładnie.
- Komendy: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run simulate` (symulacja 30 dni z tabelami), `npm run check` (lint + typy + testy + build + budżet rozmiaru).
