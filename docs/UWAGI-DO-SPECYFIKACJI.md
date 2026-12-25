# Uwagi do specyfikacji (ANALIZA.md i SPEC.md)

Stan na 2026-12-09; przegląd z weryfikacją faktów w źródłach pierwotnych. „Etap N” oznacza tu etap realizacji z §11 SPEC, a „poziom N” – etap programu z tabeli w §6 (np. poziom 2b).

## Najważniejsze w skrócie

- **Popraw algorytm powtórek przed Etapem 2 (G5, jedyna uwaga blokująca).** §5.3 podnosi pudełko Leitnera przy każdej poprawnej odpowiedzi. Nowa litera kończy więc pierwszy dzień w pudełku 3–5 i wraca dopiero po 4–14 dniach. Pudełko może rosnąć najwyżej raz dziennie.
- **Adres aplikacji jest wybrany i ma się nie zmieniać (G17, decyzje 1–2).** Postęp i nagrania należą do adresu (origin), nie do serwera. Aplikacja zostaje na stronie projektu GitHub Pages i dzieli origin z innymi stronami konta; zasady są w `docs/HOSTING.md`.
- **Sprawdzaj słowa grafem po grafemie, nie litera po literze (G1–G3).** Reguły z §6 i §12 oraz kryterium 13.4 liczą litery. Na poziomie 5 przepuszczają słowa SZAFA i RZEKA; zatrzyma je tylko ręcznie spisana lista sylab. Słów takich jak PIES nie zatrzymuje żadna reguła. Słowa tylko słyszane (`cue`) oddziel od słów do czytania (`reading`).
- **Zapisz kolejność i tempo nowych kroków programu (G6, G7, decyzja 5).** Spółgłoska wchodzi razem z rodziną sylab jako jeden krok. Następny krok wchodzi dopiero wtedy, gdy każdy wprowadzony element bieżącego poziomu ma co najmniej 80% poprawnych wśród ostatnich (co najmniej 5) pierwszych prób i poprawne odpowiedzi z co najmniej 2 różnych dni.
- **Dopuszczaj ćwiczenia według dostępnych treści, nie według kolumny „Etapy” w §4 (G4, G8).** Inaczej pierwsze prawdziwe czytanie (E7) pojawi się dopiero po 14 literach, a pierwsze sesje nie mają z czego zbudować rozgrzewki ani dystraktorów.
- **Składaj polecenia dla dziecka z kluczy audio (G19).** Piper czyta „M” jako „em”, a „Y” jako „igrek”. Zadanie bez potrzebnego dźwięku nie trafia do sesji (G9).
- **Na iPadzie zainstalowana aplikacja ma pamięć oddzieloną od Safari (G22).** Nagrania z karty Safari do niej nie trafią, więc zainstaluj ją przed nagrywaniem. Eksport i import z nagraniami przenieś do Etapu 3 (decyzja 7).
- **Odtwarzaj dźwięk własnym modułem Web Audio z `navigator.audioSession.type = "playback"` (G21).** Bez tego ustawienia tryb cichy najpewniej wyciszy dźwięk (WebKit 237322 opisuje to dla przełącznika dzwonka; dla iPada to założenie).
- **Uwzględnij ograniczenia iPada.** Orientacji nie da się zablokować, Fullscreen API ma sens tylko na Androidzie, a lewy górny róg zajmują kontrolki okna. Przenieś przycisk 🔊 z §3.3.
- **Przepisz kryteria 13.1–13.4, 13.7 i 13.8 oraz kryterium Etapu 2, a audyt Lighthouse PWA z Etapu 8 zastąp testami (G9, G23, G26).** Lighthouse usunął kategorię PWA w wersji 12.

## Co zmieniono już w Etapie 1

Decyzje z planu Etapu 1 (`docs/superpowers/plans/2026-12-09-etap-1-szkielet.md`). Obowiązują w kolejnych etapach.

- **Hosting: GitHub Pages wdrażany przez GitHub Actions.** Ścieżkę bazową ustawia `BASE_PATH` (`/<repo>/` albo `/` przy własnym adresie). Ekrany przełącza stan Reacta, bez routera i ścieżek URL. Dzięki temu Pages nie potrzebuje reguł przepisywania adresów, a gest „wstecz” na iPadzie nie ma dokąd wrócić. Wybór adresu: G17 i `docs/HOSTING.md`.
- **Dotknięcie ▶ (zdarzenie `click`) wykonuje po kolei:** odblokowanie dźwięku, `navigator.storage.persist()` i, tylko na Androidzie, pełny ekran. Powody opisuje rozdział „Ograniczenia platform”.
- **Wykrywanie instalacji uznaje też `(display-mode: fullscreen)`.** Przy `display: "fullscreen"` w manifeście zainstalowana aplikacja zgłasza `fullscreen`, a nie `standalone`, na Androidzie i na iOS (WebKit 264218).
- **Nakładka „obróć tablet” jest zawsze obecna w pionie:** animowana ikona dla dziecka i jedna linijka dla rodzica (G18).
- **Przytrzymanie kłódki przez 3 s otwiera tymczasowy panel rodzica.** Panel pokazuje tryb uruchomienia, gotowość offline, trwałą pamięć, zajęte miejsce i stan dźwięku. W karcie Safari na iOS ostrzega, że dane karty i aplikacji z ekranu początkowego są oddzielne (G22). Pełna bramka przyjdzie w Etapie 7 (G31).
- **Panel zawiera instrukcje dla rodzica:** instalacja (jedna ikona, nigdy jej nie usuwaj), test offline dopiero po komunikacie „gotowe” (M1), Dostęp nadzorowany z wyłączonym „Ruchem” (iPad), blokada obrotu i przypinanie aplikacji z PIN-em (Android).
- **W lewym górnym rogu nie ma nic do dotykania.** Kłódka stoi w prawym górnym rogu, a elementy dotykowe trzymają odstęp od góry `max(env(safe-area-inset-top), 24px)`.
- **Gesty blokuje skrypt i CSS:** szczypanie, menu długiego dotyku, zaznaczanie, przeciąganie, podwójne dotknięcie. Sam `meta viewport` nie wystarcza (M2).
- **Prekeszowanie opiera się na jawnej liście `globPatterns`** (vite.config.ts; svg, png, ico, woff2), bo Workbox domyślnie bierze tylko js, wasm, css i html. Pliki mp3 dojdą w Etapie 3 (G21).
- **Aktualizacje service workera działają w trybie `prompt`.** Nową wersję instaluje rodzic przyciskiem w panelu. Aplikacja sprawdza aktualizację po powrocie z tła (`visibilitychange`), bo iOS wznawia ją bez nawigacji. Plik `sw.js` nigdy nie zmienia nazwy: zainstalowana aplikacja sprawdza aktualizacje pod adresem, pod którym zarejestrowano service workera, więc po zmianie nazwy każde sprawdzenie kończyłoby się błędem 404, a aplikacja zostałaby na starej wersji (`docs/HOSTING.md`, rozdział 8).
- **CSP w `<meta>` i test Playwright pilnują, żeby żadne żądanie nie wyszło poza adres aplikacji.** To podstawa nowego brzmienia 13.8 (G23).
- **Testy Playwright w Chromium (manifest, service worker, offline), panel Application w DevTools i lista kontrolna na tablecie zastępują audyt Lighthouse PWA (G26).**
- **Czcionka Andika jest ładowana tylko w podzbiorze latin i z polskimi literami wyciętymi z latin-ext** (Ó/ó są w latin, Ą–Ż w latin-ext), przez własne reguły `@font-face`, bez cyrylicy i wietnamskiego. Cały latin-ext to 160 KB znaków, których aplikacja nie pokazuje, a wycięty ma 9 KB; zwolnione miejsce w budżecie 500 KB (SPEC §9) zajmą obrazki poziomów 6–8. Licencja OFL na to pozwala, bo autorzy nie zastrzegli nazwy czcionki. Teksty treści zapisuj w NFC, bo podzbiory nie mają znaków łączących (ogonka, kropki).

## Co zmieniono w Etapie 2

Decyzje z planu Etapu 2 (`docs/superpowers/plans/2026-12-10-etap-2-tresci-i-silnik.md`, tabele „Owner decisions adopted as defaults” i „Decisions”). Na decyzje 4, 5 i 7 nie było odpowiedzi, więc obowiązują rekomendacje jako ustawienia domyślne. Wszystkie liczby silnika są w jednym obiekcie `DEFAULT_ENGINE_PARAMS` (`src/engine/params.ts`); po każdej zmianie uruchom `npm run simulate`.

- **Decyzja 4: tylko wielkie litery.** Ustawienia nie mają przełącznika wielkości liter. Identyfikatory nazywają literę, nie jej kształt (`letter:m`, `syl:ma`), więc małe litery dojdą później jako nowy rodzaj elementu, bez zmiany zapisanych danych (G12). Doszły po MVP: „Małe litery” na końcu tego dokumentu.
- **Decyzja 5: 25 kroków programu.** Krok to samogłoska (A U I O E Y), spółgłoska z rodziną sylab otwartych (17 kroków) albo grupa sylab zamkniętych (2 kroki na poziomie 5). Najwyżej 1 nowy krok dziennie; pierwsza sesja spółgłoski wprowadza literę i 3 sylaby (krótka sesja: 2), następne po 3 (2). Odblokowanie: każda wprowadzona litera i sylaba bieżącego poziomu ma co najmniej 80% poprawnych wśród ostatnich 5 pierwszych prób i poprawne odpowiedzi z co najmniej 2 dni. Hamulec: więcej niż 2 elementy w pudełku 0. Słaby dzień (G6): co najmniej 5 ocenionych odpowiedzi przed punktem kontrolnym i mniej niż 60% poprawnych. Sesja dodatkowa: tylko powtórki.
- **Decyzja 7: eksport i import w Etapie 3**, razem z nagrywaniem.
- **G5 zrobione według propozycji.** O pudełku decyduje pierwsza oceniona odpowiedź dnia, pudełko rośnie najwyżej raz dziennie, późniejsze odpowiedzi i wypełniacze mogą je tylko obniżyć, a stan elementu (`new`, `learning`, `mastered`) jest wyliczany, nie zapisywany. Przy kilku sesjach dziennie zmienia je tylko pierwsza, która pytała o element („Sesje bez limitu dziennego”).
- **Odstępstwa od tych uwag, każde jako jeden parametr** (do potwierdzenia, pytanie 5 w planie):
  - G13: poprawna odpowiedź może stać w tym samym miejscu najwyżej 2 razy z rzędu (`session.maxSamePositionInRow` = 2). Dosłowne „nigdy dwa razy” sprawia, że w zadaniach z 2 odpowiedziami poprawna stoi na przemian po lewej i po prawej, więc dziecko odgadłoby ją bez czytania.
  - G6: A, U i I wchodzą bez warunku odblokowania (`unlock.bootstrapLetters` = 3). Przy 1 program staje po A; 2 to minimum, ale wtedy w krótkich sesjach kryterium spełnia 94 ze 100 symulacji.
  - G6: hamulec liczy tylko litery i sylaby z co najmniej jedną ocenioną odpowiedzią (`brake.kinds`). Inaczej każda nowa spółgłoska hamowałaby następnego dnia, bo jej sylaby w dniu wprowadzenia są tylko pokazywane.
  - G7: słowo staje się dostępne dzień po wprowadzeniu jego ostatniej litery lub sylaby (`words.delayDays` = 1), żeby dziecko nie czytało sylab, na które jeszcze nie odpowiadało.
  - Treści: samogłoski w kolejności A U I O E Y (SPEC §6: A O U I E Y), bez LALI (OpenMoji 17.0.0 nie ma lalki), Y bez słowa-wskazówki (G3).
- **Kryterium Etapu 2 to symulacja 30 dni w `npm test`** (100 przebiegów z ziarnami 1–100 na wiersz). Przy 85% poprawnych samogłoski oraz M i L poznaje 100 ze 100 symulowanych dzieci w sesjach normalnych (krótkich: 97), L zaczyna się w medianie 15. dnia (krótkich: 21.), a do dnia 30 w medianie zaczyna się 11 z 25 kroków (krótkich: 9), więc poziom 5 (od kroku 18) zwykle nie zaczyna się w pierwszym miesiącu. We wszystkich 5 wierszach (także przy 60% poprawnych) 0 naruszeń reguł. Wyniki i ich odczyt: `npm run simulate` i `README.md`.
- **Polecenia dla dziecka to sekwencje kluczy audio** (G19), a teksty fraz leżą w `src/content/phrases.ts`, nie w `strings.pl.ts`: dziecko ich nie widzi, a skrypt Node z Etapu 3 czyta je bez importów aplikacji.
- **Nagrania rodzica: całe MVP potrzebuje 126 plików** (23 głoski, 88 sylab otwartych, 15 zamkniętych), bo M4 obejmuje też sylaby zamknięte. Bez nagrań sylab zamkniętych program staje na kroku 18 (pytanie 8 w planie).
- **Baza `czytam-z-sowka` w IndexedDB** (`idb` 8.0.4, schemat w wersji 1). Nazwy bazy nie wolno zmienić po pierwszym wydaniu. Nagrania zapisujemy jako `ArrayBuffer` z typem MIME, nigdy jako `Blob` (WebKit 235687). Panel rodzica pokazuje stan bazy, np. „działa (wersja 1)”. Gdy bazę usunięto pod działającą aplikacją (wyczyszczone dane witryny), aplikacja przestaje zapisywać i pokazuje „niedostępna (StorageLostError)”, zamiast po cichu zakładać pustą bazę.
- **Sesja zapamiętuje swój czas aktywny** (G25), więc po przeładowaniu wznowiona sesja liczy czas dalej. Ekrany z Etapu 4 muszą zaczynać zegar od zapisanej wartości.

## Co zmieniono w Etapie 3

Plan: `docs/superpowers/plans/2026-12-18-etap-3-audio.md`. Na decyzje 3 i 7 nie było odpowiedzi, więc obowiązują rekomendacje.

- **Decyzja 3: głos `pl_PL-gosia-medium`** (Piper 1.9.0). Atrybucja Hi-Fi TTS (CC BY 4.0) w `CREDITS.md` i w panelu rodzica; karta modelu w `docs/audio/`. 215 plików MP3 (12 fraz, 103 sylaby, 100 słów, razem ok. 1,1 MB) leży w repozytorium i w prekeszu. Sylaby MI, MU, TO i WE espeak-ng czytał jak nieakcentowane słowa; mają fonemy z akcentem w `scripts/audio/overrides.ts` (G20).
- **Decyzja 7: eksport i import w Etapie 3**, nagrania domyślnie w kopii. Eksport to dwa dotknięcia (przygotuj, potem udostępnij), bo `navigator.share()` wymaga świeżej aktywacji. Import zastępuje postęp, sesje, bieżącą sesję i ustawienia, a nagrania dołącza; reset nadal nie kasuje nagrań (G22).
- **G16: nagrania zapisujemy jako przycięty WAV** (mono, 16 bit, 24 kHz), zdekodowany i przycięty w Web Audio. WAV dekoduje się w każdej przeglądarce, więc omija błąd `decodeAudioData` dla AAC w iPadOS 27.0 i przenosi się między iPadem a Androidem. Gdy dekodowanie zawiedzie, nagranie nie jest zapisywane, a panel prosi o aktualizację systemu (do 2026-12-22 zostawały surowe bajty z MediaRecorder, których tablet nie umiał odtworzyć).
- **§3.5 auto-stop:** najwyżej 3 s; koniec 0,6 s po ostatnim dźwięku; brak dźwięku przez 2 s to „nic nie usłyszałem” (nic się nie zapisuje). Odliczanie 3-2-1 jest tylko na ekranie, po otwarciu mikrofonu: dźwięk zostałby nagrany.
- **G30: imię dziecka** to osobny slot `rec:child_name` na liście nagrań (127 pozycji: imię, 23 głoski, 103 sylaby); słowa są tylko z plików (SPEC §7.2 „opcjonalnie”).
- **G22: na iOS poza zainstalowaną aplikacją nagrywanie jest zablokowane**; build deweloperski (`import.meta.env.DEV`) pozwala nagrywać wszędzie.
- **Strażnik zamrożonego `AudioContext`** (WebKit 263627): po powrocie z tła, gdy kontekst jest „running”, a `currentTime` nie rośnie przez 300 ms, aplikacja robi `suspend()` i `resume()`.
- **Efekty dźwiękowe** (sukces, błąd) będą syntetyzowane w Etapie 4, jak dzwonek z Etapu 1; pliki CC0 nie są potrzebne.

## Co zmieniono w Etapie 4

Plan: `docs/superpowers/plans/2026-12-21-etap-4-sesja.md`. Na pytania z G24 nie było odpowiedzi, więc obowiązują rekomendacje.

- **G24: wszystkie osiem typów ćwiczeń już w Etapie 4, obsługiwane dotknięciem.** Silnik z Etapu 2 planuje E0–E7, a build z samymi E1–E3 zatrzymałby dziecko na samogłoskach. W E4 główną akcją jest dotknięcie strzałki (G29), w E6 dotknięcie kafelka wkłada go do pierwszego pustego miejsca. Etap 5 dodaje przeciąganie i animację „zjeżdżalni”.
- **Przycisk 🔊 „powtórz polecenie” stoi w lewym dolnym rogu**, nie w lewym górnym (§3.3): tam leżą kontrolki okna iPadOS 26. Kropki postępu są u góry, kłódka w prawym górnym rogu.
- **G28: informacja zwrotna.** Po dobrej odpowiedzi: dźwięk sukcesu i nagranie elementu, pochwała co drugą dobrą odpowiedź (kolejno z puli Brawo / Super / Świetnie). Następne zadanie po końcu sekwencji, najpóźniej po ok. 2 s; dotknięcie ekranu pomija resztę.
- **Błędy i bezczynność (§4, G25).** Pierwsza zła odpowiedź: łagodny dźwięk, kafelek się trzęsie i szarzeje, polecenie wraca. Druga: poprawny kafelek pulsuje i tylko on reaguje; ocena `wrong`. Licznik bezczynności rusza po końcu polecenia: po 8 s polecenie wraca, po trzecim powtórzeniu poprawny kafelek jest podświetlony, a ocena to `hinted`.
- **G25: liczy się tylko czas widocznej aplikacji.** Po powrocie z tła sesja czeka na ekranie z ▶ (fraza „Czekam na ciebie.”); jego dotknięcie wznawia dźwięk, blokadę wygaszania i powtarza polecenie. Przerwana sesja wraca tego samego dnia od przerwanego zadania; sesja liczy się jako dzisiejsza po pokazaniu nagrody.
- **Wake Lock:** blokada wygaszania ekranu w dotknięciu ▶ (po `persist()`, przed pełnym ekranem) i w dotknięciu, które wznawia sesję; zwalniana na ekranie startowym i w panelu rodzica. Odmowę systemu aplikacja pomija.
- **Dźwięk nigdy nie zatrzymuje sesji.** Sesja czeka na koniec każdego polecenia, a zamrożony albo przerwany `AudioContext` (WebKit 263627) może nigdy nie zgłosić `ended`. Odtwarzacz kończy więc dźwięk sam 1,5 s po jego długości (`PLAY_END_GRACE_MS`).
- **Efekty dźwiękowe są syntetyzowane** (sukces i łagodny dźwięk błędu, jak dzwonek z Etapu 1), cichsze niż głos; plików CC0 nie ma.
- **Nowe frazy:** „Cześć!”, „Poczytamy?”, „Do jutra!”, „Dziś już ćwiczyliśmy. Wróć jutro!”, „Czekam na ciebie.”, pochwały i „Znasz już literkę” (po niej głoska z nagrania rodzica, G19). Imię dziecka w powitaniu tylko z nagrania `rec:child_name` (G30).
- **Obrazki:** SVG z OpenMoji używane przez program kopiuje `npm run pictures` do `public/pictures/<kod>.svg`; pliki są w repozytorium i w prekeszu (svg), a test pilnuje, że są identyczne z plikami pakietu.
- **Nagroda (album naklejek dopiero w Etapie 6):** szczęśliwa sowa, gwiazdka i litery opanowane w tej sesji („Znasz już literkę M!” z głoską), potem „Do jutra!” i ekran startowy w stanie „Dziś już ćwiczyliśmy”.
- **Sesja dodatkowa do testów (G24):** panel rodzica → „Urządzenie” pokazuje stan dzisiejszej sesji i przycisk „Pozwól na dodatkową sesję dziś” (`extraSessionDate` = dziś, tylko powtórki). W Etapie 7 przejdzie do ustawień.
- **G9: brak dźwięku do każdego zadania** wraca na ekran startowy z komunikatem dla rodzica, a Sówka mówi „Poproś rodzica o pomoc”; zakładka „Nagrania” wymienia, co nagrać najpierw.
- **Poprawki po przeglądzie (2026-12-21).** Pauza zatrzymuje całe zadanie: w tle i na ekranie z ▶ nie ma poleceń, licznika bezczynności ani podpowiedzi. Aplikacja otwarta przez noc zaczyna nową sesję (z ekranu startowego i z ekranu pauzy). Błąd i odpowiedź zapisują się od razu, więc przerwanie zadania ich nie kasuje. Pochwałę pomija koniec dotknięcia, a dotknięcia w pierwszych 400 ms zadania się nie liczą. Podpowiedź w E7 tylko czyta sylaby i nie wskazuje obrazka. Pochwała nie zaczyna się później niż 1,6 s po dotknięciu, żeby jej nie ucinać.
- **Kafelki:** rozmiar wynika z najdłuższego napisu w zadaniu, więc sylaby zamknięte (DOM, WER) mieszczą się na kafelku; pojedyncze litery mają ok. 120 px (§9). Dolny pas ekranu jest zarezerwowany dla 🔊 i sowy.
- **Sesja dodatkowa:** jedna dziennie; po niej panel rodzica nie pokazuje już przycisku.

## Co zmieniono w Etapie 5

Plan: `docs/superpowers/plans/2026-12-21-etap-5-przeciaganie.md`.

- **E6: przeciąganie i dotknięcie są równorzędne.** Dotknięty kafelek wchodzi do pierwszego pustego miejsca, przeciągnięty tam, gdzie go upuszczono. Naciśnięcie, które oddaliło się o mniej niż 24 px, to dotknięcie: palec pięciolatka drży.
- **Upuszczenie ocenia się względem miejsca, na które trafił kafelek**, w dowolnej kolejności: DY na drugim miejscu LODY jest dobrze, choć pierwsze jest puste. Dobra sylaba na złym miejscu to błąd (G29). Upuszczenie obok miejsc, przerwane przeciągnięcie i pauza nie są odpowiedzią. Wystarczy przykryć jedną piątą miejsca (ANALIZA §4: „z dużą tolerancją upuszczenia”).
- **Po drugim błędzie** tylko pulsujący kafelek daje się wstawić i zawsze trafia na swoje miejsce.
- **E4: ruchem steruje dźwięk.** Każda część zjeżdża, gdy ją słychać, potem obie stają się jednym kafelkiem z sylabą. Głoski zwarte i C nie mają osobnego dźwięku (G10), więc litery zjeżdżają się w ciszy. Jeden ruch trwa 450 ms (§4: najwyżej 600 ms). Zaczyna dotknięcie strzałki albo pierwszej litery; przeciągania w E4 nie ma (ANALIZA §4 dopuszcza je tylko w „Ułóż słowo”).
- **E6 pokazuje najwyżej 4 kafelki** (`words.e6MaxTiles`; §4: 2–4 opcje). Słowo z czterech sylab (AWOKADO) nie dostaje kafelka nadmiarowego, a LOKOMOTYWA (pięć sylab) nie trafia do E6 i zaczyna od E7.
- **Dźwięki zadania są dekodowane, gdy zadanie się pojawia** (`preload`), więc reakcja nie czeka na plik.
- **Poprawki po przeglądzie (2026-12-21).** Podwójne dotknięcie złego kafelka to jeden błąd, a nie dwa. Dłoń oparta na innym kafelku nie blokuje przeciągania i nie odpowiada. O miejscu upuszczenia decyduje to, co widać: miejsce zakryte przez kafelek, a palec tylko rozstrzyga między sąsiadami. Dotknięcia z pierwszych 400 ms nie liczą się też w E1 i E4 oraz po powrocie z pauzy. Podpowiedź zapisuje się od razu, więc przerwane zadanie po powrocie nadal ma ocenę `hinted`. Gdy przez 12 powtórzeń polecenia nikt nie odpowiada (ok. 2 minuty), sesja przechodzi na ekran z ▶, milknie i pozwala wygasić ekran.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy dobra sylaba na złym miejscu ma być błędem; czy słowo jednosylabowe w E7 ma mieć podpowiedź, która czyta je w całości.

## Co zmieniono w Etapie 6

Plan: `docs/superpowers/plans/2026-12-21-etap-6-motywacja.md`.

- **Maskotką jest długi, szczupły szary kotek** (życzenie właściciela z 2026-12-21, wzorem pluszak 70 cm), a nie sówka ze SPEC. Rysunek jest własny. Aplikacja nazywa się „Czytam z Kotkiem”, ikona „Kotek” (`src/config/app.config.ts`). Nazwy bazy, formatu kopii i pakietu zostają z „sowka”, bo od nich zależą dane. SPEC.md i ANALIZA.md zostają w pierwotnym brzmieniu.
- **Album nie jest zapisywany** (inaczej niż `sticker` w §8 i G16): wynika z zakończonych sesji i `masteredAt`. Jedna naklejka za dzień i rodzaj sesji, także za sesję dodatkową (od 2026-12-25 za każdą skończoną: „Sesje bez limitu dziennego” na końcu tego dokumentu). Sesja porzucona do następnego dnia nie daje naklejki (G25). Reset postępu opróżni też album.
- **Naklejki to 72 obrazki OpenMoji**, które i tak są w aplikacji, w zamrożonej kolejności; potem te same ze złotą i tęczową ramką (razem 216 sesji).
- **Mapa: jedna wyspa na krok programu (25).** Zdobyta wyspa (`masteredAt`) nigdy nie traci koloru, choć element może wrócić do nauki. Kroki z sylabami zamkniętymi pokazują sylabę (KOT). Bieżąca wyspa to krok w toku albo ostatni ukończony, bo następna litera bywa odległa o kilka dni.
- **Mapa sama przechodzi do pierwszego zadania** 2,5 s po powitaniu; „▶ Graj” z §3.2 i pulsująca wyspa tylko to przyspieszają (pulsowanie wszędzie w aplikacji znaczy „dotknij”), więc dziecko nie potrzebuje polecenia. Przerwana sesja wraca bez mapy. Wyłącznik (`showMap`) dojdzie w panelu w Etapie 7.
- **Koniec przygody (M6):** ostatnia wyspa jest zdobyta i stoi na niej chorągiewka.
- **Nowa fraza:** „Dostajesz naklejkę!”.
- **Baza, która nie odpowiada:** WebKit raz przez ponad 5 s nie odpowiedział po dwóch szybkich uruchomieniach. Po 8 s aplikacja wraca na początek i mówi „Poproś rodzica o pomoc”, zamiast pokazywać pusty ekran.
- **Poprawki po przeglądzie (2026-12-21).** Zakończona sesja zapisuje litery, które nazwała nagroda, więc każda litera jest ogłaszana dokładnie raz, także po zmianie zegara tabletu i po zastąpieniu sesji. Drugi błąd i podpowiedź po bezczynności też wywołują minę „myśli”.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): nazwa „Kotek”; czy sesja dodatkowa ma dawać naklejkę; czy reset postępu ma opróżniać album.

## Co zmieniono w Etapie 7

Plan: `docs/superpowers/plans/2026-12-21-etap-7-panel-rodzica.md`.

- **Bramka (decyzja 8, G31):** po 3 s przytrzymania liczba zapisana słowem i małymi literami, sześć odpowiedzi cyframi. Błąd blokuje bramkę na 30 s (także po wyjściu) i daje nowe pytanie. Bramka milczy; dziecko wychodzi domkiem, a po minucie bez odpowiedzi aplikacja sama wraca na początek.
- **Panel zamyka się**, gdy aplikacja była w tle dłużej niż 5 minut: tablet może mieć już dziecko.
- **Postęp:** stan, ostatnie 10 pierwszych odpowiedzi z dziennika (silnik pamięta tylko 5) i dwie najczęstsze pomyłki z 14 dni, w obie strony. Kalendarz obejmuje 6 tygodni i odróżnia sesje przerwane. Z sylab widać tylko poznane.
- **Znane litery (Z4)** wchodzą do programu razem z następną nową sesją, a nie od razu; do tego czasu zaznaczenie można cofnąć. Liter będących już w programie nie da się odznaczyć.
- **Głośność** ma dolną granicę 20%, bo dziecko nie przeczyta polecenia, którego nie słyszy.
- **Reset** usuwa postęp, historię, album i mapę; zostają nagrania, ustawienia i znane litery. Potwierdzenie wymienia album i proponuje najpierw kopię.
- **Imię dziecka** służy tylko do nagłówka w panelu; powitanie używa nagrania (G30).
- **Ukryte:** przełącznik wielkości liter (Z5, decyzja 4). Słowa osobiste (G30) zostają na czas po MVP (są od 2026-12-24: ostatni rozdział).

## Co zmieniono w Etapie 8

Plan: `docs/superpowers/plans/2026-12-22-etap-8-szlif.md`.

- **Pełna sesja w Playwright** na obu urządzeniach: od ▶ przez mapę i 20 zadań do naklejki i albumu, bez dotykania mapy ani nagrody, bez błędów i bez żądań poza adres aplikacji (13.2, 13.8). Osobny test przechodzi całą sesję w trybie samolotowym (Chromium).
- **Zamiast Lighthouse:** `e2e/install.spec.ts` pyta pełne Chromium o powody, dla których aplikacji nie da się zainstalować; lista musi być pusta. Drugi test podaje manifest bez ikon i sprawdza, że powód się pojawia, bo okrojone Chromium z Playwright zawsze zwraca pustą listę.
- **13.3 ma liczbę w panelu:** „Sesja trwa zwykle ok. N min” to mediana z pięciu ostatnich ukończonych sesji, od ▶ do nagrody. Wlicza przerwy, bo zapis sesji zna tylko początek i koniec, więc wartość może być zawyżona.
- **Po przeglądzie Etapu 7:** bramka porzucona bez odpowiedzi nie kasuje komunikatu o brakujących nagraniach; po błędzie bazy panel otwiera się na „O aplikacji”; „Postęp” i „Ustawienia” mówią, że baza nie odpowiada, zamiast pokazywać pustą zakładkę; kopia z uszkodzonymi odpowiedziami jest odrzucana przed wczytaniem.
- **Zostaje właścicielowi:** odbiór na tablecie z dzieckiem (README, „Odbiór: test na tablecie z dzieckiem”) i odsłuch poleceń, zwłaszcza „Dostajesz naklejkę!”.

## Co zmieniono po przeglądzie całości (2026-12-22)

Przegląd całego MVP przed publikacją. Gdy wcześniejszy rozdział mówi co innego, obowiązuje ten.

- **Dotknięcie pięciolatka zawsze się liczy.** Chromium nie wysyła `click`, gdy palec leży na ekranie dłużej niż ok. 0,7 s, przesunie się o ponad 15 px albo gdy gdziekolwiek na ekranie leży dłoń. Na ekranach dziecka brakujące kliknięcie dosyła `src/platform/taps.ts`, z tymi samymi regułami co E6: przesunięcie poniżej 24 px to dotknięcie, a dłoń oparta o ekran nie odpowiada.
- **Palec czy dłoń? Decyduje czas.** Dłoń leży długo przed palcem albo zostaje po nim. Dłoń obok przycisków nigdy nie odbiera dotknięcia. Dwóch długich naciśnięć na dwóch kafelkach naraz nie da się odróżnić, więc nie liczy się żadne: zgubione dotknięcie dziecko powtórzy, a zła odpowiedź zostałaby zapisana. W E6 dłonią jest też wszystko poza kafelkiem, który właśnie jedzie za palcem.
- **Informacja zwrotna (G28).** Dotknięcie pomija jej resztę dopiero wtedy, gdy dziecko usłyszało element. Wcześniej drugie dotknięcie z podwójnego ucinało słowo, które dziecko właśnie przeczytało.
- **Program nie staje po cichu (G9).** „Nagraj najpierw” obejmuje sześć kroków programu, a nie bieżący i następny: na początku to 11 nagrań (wszystkie samogłoski i pięć spółgłosek do zabaw ze słuchu), potem co najmniej tydzień nauki przy jednej sesji dziennie. Gdy rodzic zagląda tam raz w tygodniu, program przy jednej sesji dziennie nie czeka na nagranie nigdy, przy dwóch raz lub dwa razy na 45 dni, a przy trzech pięć razy. Gdy brakuje nagrań do kolejnej litery albo rodzic usunął nagranie litery, której dziecko jeszcze się uczy, mówią o tym ekran startowy i zakładka „Postęp”. Zdanie na ekranie startowym ma stałe miejsce pod kotkiem: pojawia się dopiero po odczycie bazy i nie może wtedy odsunąć ▶ spod palca.
- **Nagrania są tak głośne jak głos z plików (§7).** Mikrofon bez AGC (M3) daje ciche nagrania, nawet o 20 dB. Każde dostaje jedno stałe wzmocnienie: najgłośniejsze 300 ms na −17 dBFS, szczyt najwyżej −1 dBFS, wzmocnienie najwyżej 24 dB.
- **Długość sesji z pomiaru, a nie z §3.2:** „Krótka – 12 zadań, zwykle 2–3 minuty”, „Normalna – 20 zadań, zwykle 3–5 minut” zamiast ~5 i ~8 minut. Przy prawdziwych długościach dźwięków 8 minut wymagałoby ok. 16 s namysłu na każde zadanie. Liczb w silniku nie zmieniono: zdecyduj po pomiarze czasu dziecka (13.3).
- **Dwa otwarte okna.** Reset i wczytanie kopii zwiększają numer `generation` w bazie, a sesja zapisuje zmiany z numerem, od którego zaczęła. Zapis sesji sprzed resetu jest odrzucany; bez tego drugie okno przywracało usunięty postęp.
- **Aktualizację obsługuje własny kod** (`src/pwa/updates.ts`), który czyta stan wprost z rejestracji service workera i z Cache Storage. Klient wtyczki po przerwanym pobieraniu stale mówił „brak nowej wersji”. Panel odróżnia teraz brak internetu i nieudane pobieranie, a instalacja w jednym oknie nie przeładowuje innych. Pobieranie przerywa jeden plik z ponad 300, który nie dotrze, a na iPadzie także brak pamięci. Na żywej stronie pierwsze pobieranie urwało się raz (2026-12-22, po 229 z 329 plików) i otwarta aplikacja nic z tym nie robiła. Teraz, dopóki brakuje plików, co 30 s sama pobiera resztę. Po przerwanym pierwszym pobieraniu rejestruje się przy tym od nowa (przeglądarka usuwa wtedy całą rejestrację), a gdy nowa wersja nie odpowiada na „Zainstaluj”, po 3 s strona i tak się przeładowuje. Dwie nowe wersje wydane jedna po drugiej instalują się po kolei: panel proponuje drugą dopiero po zainstalowaniu pierwszej. Pobierana równocześnie traciła pliki (nowy service worker kasuje wszystko, czego nie ma na jego liście) i aplikacja nie otwierała się bez internetu.
- **Nagranie przerywa też wyjście z aplikacji**, nie tylko z zakładki: dobrego nagrania nie zastąpią odgłosy pokoju. „Anuluj” nie stoi w miejscu „Nagraj”, bo podwójne stuknięcie kasowało nagranie, które właśnie się zaczęło.
- **Offline od pierwszego uruchomienia (M1):** pierwszy service worker od razu przejmuje stronę (`clientsClaim`), więc nie trzeba otwierać aplikacji drugi raz. Pierwsze pobranie (846 plików po 8 naraz) trwa ok. 20 s w WebKicie i 45–80 s w Chromium, które instalowanemu workerowi daje tylko trzy zapytania naraz (zmierzone na działającej stronie; dłużej tuż po publikacji). Po jednym pliku, jak robi to Workbox, trwałoby 2–4 minuty. Aplikacja zamknięta w połowie pobiera przy następnym uruchomieniu tylko resztę, a aktualizacja tylko zmienione pliki.
- **Adres zostaje (G17, decyzje 1–2):** strona projektu na obecnym koncie, z originem wspólnym z innymi stronami tego konta. Nie wolno zmienić nazwy konta ani repozytorium ani ustawić własnej domeny, a inne strony mogą kasować tylko własne dane (`docs/HOSTING.md`, „Zasady dla wspólnego adresu”).
- **Pliki aplikacji wracają same.** Inna strona tego konta mogła skasować „wszystkie cudze” cache albo wyrejestrować naszego service workera: aplikacja przestawała wtedy otwierać się offline, a panel nadal mówił „gotowe”. Teraz `src/pwa/updates.ts` sprawdza przy starcie i przy każdym sprawdzeniu aktualizacji, czy pliki są, i w razie potrzeby pobiera je od nowa w tle. Worker z odzyskanymi plikami przejmuje aplikację od razu, bez przeładowania; o nowej wersji panel mówi tylko wtedy, gdy pobrane pliki są nowsze niż otwarta strona. Skasowanej bazy (postęp, nagrania) nie odtworzy nic poza kopią zapasową.
- **Kopia zapasowa (G22):** arkusz udostępniania tylko na iPadzie. Na Androidzie plik trafia od razu do pobranych plików, bo odmowa udostępnienia zostawiała rodzica bez kopii.
- **Licencje:** pełne teksty są w `licencje.txt` obok aplikacji (składa je build), a „O aplikacji” podaje adresy zwykłym tekstem, bez linków.
- **Wymowa:** WĄŻ i RYBA mają poprawki w `scripts/audio/overrides.ts`.
- **▶ nie gra dzwonka i nie podnosi kotkowi łapek:** od Etapu 4 otwiera sesję, więc kod z Etapu 1 był martwy. Dźwięk sprawdza „Test dźwięku” w panelu.

## Zmiany w stosie technologicznym

| SPEC | Zmiana | Powód |
|---|---|---|
| Audio: Howler.js (albo własny wrapper) | Własny moduł Web Audio: `play`, `playSequence`, `stopAll`, `preload`; jeden `AudioContext`, osobne `GainNode` dla głosu i efektów | Howler też gra przez Web Audio; własny moduł jest potrzebny, bo musi sam sterować `audioSession` i wznawianiem po przerwach (G21, G25). Howler nie ma wydania nowszego niż 2.2.4 (2023-09-19; potem tylko zmiany README i BACKERS), a zgłoszenie „No sound on IOS 26” (#1767) jest otwarte. |
| Przeciąganie: `@dnd-kit/core` | Własny hak `usePointerDrag` (Pointer Events), ok. 1 KB | Porównanie na prototypach (Etap 5): `@dnd-kit/react` 0.5.3 dokłada 33 KB gzip, przy progu 4 px gubi dotknięcia, w których palec drgnie o 5 px lub więcej, i ignoruje palec, gdy na ekranie leży dłoń. Przeciąganie jest tylko w E6, a dotknięcie musi działać tak samo dobrze. |
| Animacje: Framer Motion | Przejścia i animacje CSS | „Zjeżdżalnią” steruje dźwięk, więc biblioteka nic nie upraszcza, a budżet to 500 KB. |
| Dane lokalne: idb-keyval lub Dexie | `idb` 8.0.4 | `createStore` z idb-keyval nie tworzy kilku magazynów w jednej bazie; autor odsyła do `idb` przy wielu magazynach, transakcjach i migracjach. SPEC potrzebuje magazynów na postęp, log, ustawienia i nagrania oraz migracji. Dexie też by zadziałał. |
| Build: TypeScript (strict) | TypeScript 6.0.3, przypięty | Tag `latest` w npm wskazuje 7.0.2, które nie ma API kompilatora. typescript-eslint 8.75.0 wymaga `typescript >=4.8.4 <6.1.0`. |
| Style: CSS Modules lub Tailwind | CSS Modules | §2 każe wybrać jedno rozwiązanie i stosować je konsekwentnie; wybór zapadł w Etapie 1. |
| Font: Andika lub Lexend | Andika 400 i 700 (`@fontsource/andika` 5.3.1), podzbiór latin i polskie litery z latin-ext | SIL projektuje Andikę dla początkujących czytelników: a i g są domyślnie jednopiętrowe, d ma ogonek, którego nie ma b. W Lexend litery b, d, p i q wyglądają jak geometryczne lustrzane odbicia. |
| Zapasowe źródło dźwięku: Web Speech API `pl-PL` | Usunięte | Głos może działać na zdalnym serwerze, a Chrome na Androidzie może przejść na głos angielski. Wszystkie słowa i polecenia są generowane wcześniej (G23). |
| TTS: Piper, np. `pl_PL-gosia-medium` | `piper-tts` 1.9.0 z pip, przypięty; głos pobrany na nowo; jego `MODEL_CARD` w repozytorium; atrybucja w „O aplikacji” (decyzja 3) | `rhasspy/piper` jest zarchiwizowane, rozwój trwa w `OHF-Voice/piper1-gpl`. Głos gosia wymaga Piper ≥ 1.5. Głosy gosia, darkman i mc_speech przetrenowano w XI–XII 2026 bez zmiany nazw. Kopia pobrana wcześniej to stara wersja oparta na modelu lessac, którego licencja dopuszcza tylko użycie badawcze; w `MODEL_CARD` sprawdź, z jakiego modelu powstał głos. |
| PWA: vite-plugin-pwa | Wtyczka tylko buduje manifest i `sw.js` (z `src/pwa/sw.ts`, żeby pobierał po 8 plików naraz); rejestracja i aktualizacja to własny moduł `src/pwa/updates.ts` | Klient wtyczki (workbox-window) zapamiętuje zdarzenia zamiast czytać stan: po przerwanym pobieraniu nie zauważał już nowej wersji, a aktualizacja w jednym oknie przeładowywała wszystkie. |
| Obrazki: OpenMoji, CC BY-SA 4.0 | OpenMoji 17.0.0 jako `devDependency`; do aplikacji kopiuj tylko użyte SVG; zdanie atrybucji w „O aplikacji” i `CREDITS.md` | Wszystkie emoji ze szkicu §6 istnieją w 17.0.0 (trafność obrazków: G14). Nie edytuj SVG, bo zmieniony plik staje się adaptacją na CC BY-SA. Nie ładuj obrazków z CDN: aplikacja ma działać offline. |
| Hosting: GitHub Pages / Netlify / Cloudflare Pages | GitHub Pages z GitHub Actions | Nic nie wymaga serwera. Cloudflare przydaje się głównie wtedy, gdy repozytorium ma być prywatne (G17, `docs/HOSTING.md`). |

## Ograniczenia platform (iPad, Android)

- **Pełny ekran tylko na Androidzie.** Na iPadzie Fullscreen API pokazuje nakładkę wyjścia, której nie da się usunąć, kończy się po przesunięciu w dół, a pasek stanu zasłania treść (WebKit 272392). Zainstalowana aplikacja i tak nie ma pasków przeglądarki, a `display: "fullscreen"` w manifeście nie ukrywa paska stanu (WebKit 280181). W §3.1 zmień „włącza pełny ekran, jeśli dostępny” na „włącza pełny ekran na Androidzie”.
- **Na iPadzie nie zablokujesz orientacji.** Nie ma tam `screen.orientation.lock` (wywołanie rzuca `TypeError`), a pole `orientation` w manifeście jest ignorowane. Android 16+ na tabletach (najmniejsza szerokość ≥ 600 dp) może ignorować żądania orientacji, nawet gdy `lock()` zgłasza sukces; to wniosek z kodu Chromium, nie test na urządzeniu. Nakładka „obróć tablet” zostaje na stałe (G18).
- **Lewy górny róg jest zajęty.** W trybie okien iPadOS 26 kontrolki okna leżą nad lewym górnym rogiem aplikacji. Przenieś przycisk 🔊 z §3.3 w inne stałe miejsce. Trzymaj elementy dotykowe co najmniej `max(env(safe-area-inset-top), 24px)` od górnej krawędzi, bo `env(safe-area-inset-top)` bywa równe 0 (WebKit 301994; zgłoszenia dotyczą iPhone'ów, wpływ na iPada jest nieznany).
- **Kolejność w dotknięciu ▶ (synchronicznie, przed pierwszym `await`):** najpierw dźwięk (`navigator.audioSession.type = "playback"`, cichy bufor, `resume()`), potem `navigator.storage.persist()`, od Etapu 4 `navigator.wakeLock.request("screen")`, na końcu `requestFullscreen()` (tylko Android), bo Safari 27.3 (beta) zużywa aktywację użytkownika przy tym wywołaniu. Obsługuj `click`: przy dotyku `pointerdown` i `touchstart` nie dają aktywacji.
- **Wake Lock (Etap 4).** Działa w aplikacjach z ekranu początkowego iOS od Safari 18.4 i wymaga aktywacji użytkownika. Poproś o blokadę wygaszania w dotknięciu ▶, ponów ją po powrocie z tła i zwolnij przy „Do jutra”. System może odmówić, np. przy słabej baterii; wtedy pomaga opcja autoblokady ekranu (Display Auto-Lock) w Dostępie nadzorowanym.
- **Tryb cichy (iOS).** `AudioContext` domyślnie działa w sesji „ambient”, którą wycisza przełącznik dzwonka (WebKit 237322). Tryb cichy na iPadzie najpewniej działa tak samo, ale to założenie. Pomaga `navigator.audioSession.type = "playback"` (API od Safari 16.4; według inżyniera Apple omija wyciszenie od iOS 17). Głośność ustawiaj przez `GainNode` (G21).
- **Dane na iPadzie.** Aplikacja z ekranu początkowego ma pamięć oddzieloną od Safari; traktuj każdą ikonę jak osobną pamięć. Według MDN usunięcie ikony usuwa aplikację; zakładaj, że znikną też jej dane (Apple tego nie dokumentuje). Karty Safari tracą dane po 7 dniach używania Safari bez interakcji ze stroną; domena aplikacji z ekranu początkowego jest z tej reguły wyłączona.
- **Dane na Androidzie.** Zainstalowana aplikacja (WebAPK) dzieli dane z kartami Chrome tego samego adresu, u nas także z innymi stronami konta. Wyczyszczenie danych witryny w Chrome kasuje też dane aplikacji.
- **Mikrofon na iPadzie.** Zależnie od wersji systemu aplikacja z ekranu początkowego pyta o zgodę przy każdym uruchomieniu, a WebKit domyślnie zapomina zgodę 10 minut po zakończeniu nagrywania. Wywołuj `getUserMedia` po dotknięciu i nagrywaj wszystko za jednym podejściem. Otwarty mikrofon przełącza dźwięk na `play-and-record` i ścisza odtwarzanie: nie odtwarzaj poleceń w trakcie nagrywania i zatrzymuj ścieżki mikrofonu po każdym nagraniu.
- **Gesty systemowe.** Systemowego powiększenia (Dostępność) ani gestów systemu nie zablokujesz. Na iPadzie przesunięcie od krawędzi „wstecz” nic nie robi, bo aplikacja nie dodaje wpisów historii; na Androidzie gest „wstecz” zamyka aplikację. Tylko Dostęp nadzorowany (iPad) albo przypinanie aplikacji (Android) zatrzyma dziecko w aplikacji.
- **Wersje.** Aktualne są iPadOS 27.2.1 i 26.7.3 (dla iPadów, które nie dostały wersji 27); testuj na nich. Jako minimum wymagaj 26.7.3 albo 27.2.1 (podają to README i panel rodzica): każdy iPad z iPadOS 26 może zainstalować jedną z nich. Obie są nowsze niż 26.2 (prawdopodobna, ale niepotwierdzona poprawka dźwięku po ponownym otwarciu aplikacji) i 26.5 (naprawa połączeń z IndexedDB, które psuły się aż do przeładowania). W linii 27 dopiero 27.2 naprawia `decodeAudioData`, który odrzucał poprawne pliki AAC; na iPadzie mogło to dotyczyć 27.0 i 27.0.1. Przy błędzie zamkniętej bazy albo nieprawidłowego stanu i tak otwórz bazę ponownie i powtórz operację raz. Vite 8 domyślnie celuje w Safari/iOS 16.4 i Chrome 111; starszy tablet wymaga niższego `build.target` albo `@vitejs/plugin-legacy`.

## Luki w specyfikacji

Odwołania „§…” dotyczą SPEC.md, a „ANALIZA §…” pliku ANALIZA.md. Wagi: blokujące (rozwiąż przed rozpoczęciem etapu), istotne (rozwiąż w danym etapie), drobne (popraw przy okazji). Element to litera, sylaba albo słowo z własnym pudełkiem (§5.3). Krok programu to jednostka, która według G7 wchodzi jako jeden „nowy element” z §5.1: samogłoska, spółgłoska z rodziną sylab albo wzór sylaby zamkniętej.

### Etap 1

#### G17. Adres aplikacji decyduje, gdzie żyją dane (istotne)

**Problem.** §2 zostawia hosting otwarty, a ANALIZA §6 dopuszcza serwer „lokalnie w sieci domowej”. Tymczasem postęp i nagrania należą do adresu (origin), nie do serwera. Strony projektów GitHub Pages dzielą jeden origin `<użytkownik>.github.io`, a więc także bazę danych i limit miejsca. Na GitHub Free repozytorium musi być publiczne. `http://192.168…` nie jest bezpiecznym kontekstem, więc nie zadziała tam service worker ani mikrofon.

**Propozycja.** Wdrożenie przez GitHub Actions, przełączanie ekranów stanem i `BASE_PATH` są już w Etapie 1. Ostateczny adres wybierz przed pierwszymi nagraniami (decyzje 1–2, `docs/HOSTING.md`). Usuń z ANALIZY wariant sieci domowej. Nigdy nie commituj danych osobistych: imienia, nagrań, zdjęć.

**Uwaga.** Własna domena ustawiona kiedyś na stronie użytkownika obejmie wszystkie strony projektów tego konta. Aplikacja trafiłaby wtedy na nowy origin z pustą pamięcią.

**Stan.** Rozstrzygnięte 2026-12-22: zostaje strona projektu na obecnym koncie (decyzja 1).

#### G18. Wymuszenie orientacji poziomej (drobne)

**Problem.** W Etapie 1 §11 wymienia „wymuszenie poziomu”, a §9 pokazuje w pionie komunikat „obróć tablet”. iPad nie ma `screen.orientation.lock` i ignoruje `orientation` z manifestu. Dziecko nie przeczyta komunikatu, a gdy blokada obrotu jest włączona w pionie, samo go nie zdejmie.

**Propozycja.** Rozwiązane w Etapie 1: nakładka z animowaną ikoną i jedną linijką dla rodzica, blokada orientacji tylko tam, gdzie działa (Android). Na co dzień: Dostęp nadzorowany uruchomiony w poziomie z wyłączonym „Ruchem” (iPad) albo blokada obrotu i przypinanie aplikacji (Android). W §11 zastąp „wymuszenie poziomu” opisem nakładki.

### Etap 2 — program i silnik

#### G1. Walidacja liczy litery, a nie grafemy (istotne)

**Problem.** Reguła z §6 („wyłącznie z liter wprowadzonych w etapach ≤ N”), kryterium 13.4 i zasada z §12 liczą litery. Na poziomie 5 dziecko zna S, Z, C, H, R i D, więc SZAFA, CZAPKA, RZEKA, MUCHA i DZWON przechodzą, choć SZ, CZ, RZ, CH i DZ to dwuznaki: każdy zapisuje jedną głoskę, a §6 wprowadza je dopiero na poziomie 7. Fonemizator espeak-ng, z którego korzysta głos gosia, daje SZAFA → `ʃˈafa`, RZEKA → `ʒˈɛka`, MUCHA → `mˈuxa`. Ta sama luka dotyczy `personalWords` („wszystkie ich litery są `mastered`”).

**Propozycja.** Grafem to litera albo grupa liter, która zapisuje jedną głoskę, np. SZ albo CH. Napisz jedną funkcję `toGraphemes(word)`, która dopasowuje najdłuższy grafem (DZI, DŹ, DŻ, DZ, CH, CZ, RZ, SZ oraz zmiękczenia z G2). Stosuj ją do każdego wyświetlanego napisu: słowa, kafelka sylaby, dystraktora, słowa osobistego. Dodaj testy negatywne: SZAFA, CZAPKA, RZEKA, MUCHA i DZWON muszą odpaść na poziomie 5. Przepisz zasadę z §12 na „tylko z grafemów, które dziecko już poznało”. Jawne listy sylab na poziom zostają drugą kontrolą (G11).

**Uwaga.** Drugi warunek z §6 (sylaby z listy dla danego poziomu) chroni rdzeń programu, jeśli listy są pisane ręcznie. Luka jest wszędzie tam, gdzie sprawdza się tylko litery.

#### G2. Miękkie „i” i pisownia różna od wymowy (istotne)

**Problem.** Reguła liter przepuszcza słowa, których nie da się odczytać głoska po głosce. Według ZPE „i” przed samogłoską oznacza tylko zmiękczenie, a przed spółgłoską lub na końcu wyrazu zmiękczenie i samogłoskę. PIES to `pʲˈɛs` (jedna sylaba, nie PI-ES); podobnie RAKIETA i BIEDRONKA. W słowach ZIMA (`ʑˈima`) i KONIK (`kˈɔɲik`) Z i N przed „i” czyta się jak Ź i Ń. §6 przenosi SI, CI, ZI i NI na poziom 7, ale żadna reguła tego nie wymusza.

**Propozycja.** W wyświetlanych słowach MVP odrzucaj: (1) S, Z, C, N lub DZ przed I; (2) spółgłoskę + I + samogłoskę (PIES, NIEBO). Ubezdźwięcznienie i upodobnienie (LEW `lˈɛf`, RYBKA `rˈɨpka`), podwójne litery oraz AU i EU dają tylko ostrzeżenie lintera z pisemnym uzasadnieniem. Dopisz DZI do wiersza 7 tabeli w §6 jako jednostkę na później.

**Uwaga.** Nie używaj espeak-ng jako wyroczni w testach: czyta DZ jak DŹ (G20), więc dawałby fałszywe błędy.

#### G3. Słowa tylko słyszane i słowa do czytania w jednej liście (istotne)

**Problem.** §6 daje każdemu słowu jeden poziom i jedną regułę, a słowa z E0, E1 i E3 dziecko tylko słyszy i widzi na obrazku. MIŚ (Ś, poziom 6), UCHO (CH, poziom 7), IGŁA (Ł), AUTO i EKRAN zawierają późniejsze litery. Test albo nie przejdzie na danych samej specyfikacji, albo słowa dostaną późne poziomy i znikną z E0, E1 i E3. LIS stoi na poziomie 5, a E3 używa go od poziomu 2. Słowa-klucze mają tylko M (miś) i pięć samogłosek; Y nie ma żadnego.

**Propozycja.** Dodaj pole `role: 'cue' | 'reading'`. Słowo `cue` (np. MIŚ dla M) to tylko dźwięk i obrazek, nigdy napis. Słowo `reading` jest wyświetlane i musi przejść walidację (G1, G2, G11); test rozkodowywalności obejmuje tylko te słowa. Słowa `cue` używaj w E3 dopiero wtedy, gdy dziecko poznało jego pierwszy grafem, a pierwsza głoska słowa to głoska litery z zadania (odpadają CHOMIK i SIANO). Daj słowo-klucz każdej literze MVP; Y wprowadź bez obrazka albo słowem z Y w środku.

#### G4. Kolumna „Etapy” w §4 używa numeracji z ANALIZY (istotne)

**Problem.** W §4 E5 i E6 mają „3+”, a E7 „4+”, ale to numery z ANALIZA §2.1, gdzie 3 oznacza sylaby i słowa. W §6 poziom 3 to D i W, a poziom 4 to B, N i R. Czytane dosłownie: E5 i E6 ruszają przy D i W, a E7, jedyne prawdziwe czytanie, dopiero po 14 literach. MAMA, TATA i MAPA byłyby tylko słyszane, wbrew ANALIZIE („Pierwszy sukces »czytam słowo!« bardzo szybko”). Nie wiadomo też, czy „2+” obejmuje poziom 2b.

**Propozycja.** Zastąp kolumnę regułą: typ ćwiczenia wchodzi, gdy istnieje dość rozkodowywalnych elementów. E4 od pierwszej spółgłoski, E5 od 2 wprowadzonych sylab, E6 od pierwszego wielosylabowego słowa `reading`, E7 od 3 słów `reading` z różnymi, jednoznacznymi obrazkami. E5 i E6 zaczną się wtedy na poziomie 2 (MA, MAMA), a E7 na poziomie 2b. Opcjonalnie nazwij w SPEC etapy programu „poziomami”, jak w tym dokumencie, żeby nie myliły się z etapami realizacji z §11.

#### G5. Pudełko Leitnera rośnie przy każdej poprawnej odpowiedzi (blokujące)

**Problem.** §5.3 mówi: „Poprawnie bez podpowiedzi: `box += 1`”, a §5.1 daje nowemu elementowi 3–5 zadań w pierwszej sesji. Nowa litera kończy dzień w pudełku 3–5 i wraca dopiero po 4–14 dniach, choć w pierwszych dniach jest najsłabiej utrwalona i potrzebuje powtórki nazajutrz. Pudełko ≥ 3 przy jednym dniu poprawnych odpowiedzi nie pasuje do żadnego stanu (`learning` to pudełka 0–2, `mastered` wymaga 2 dni). SPEC nie mówi, co robią podpowiedź, poprawna druga próba i podświetlenie po bezczynności.

**Propozycja.** O zmianie pudełka decyduje pierwsza oceniona odpowiedź dnia: poprawna bez podpowiedzi → +1, błędna → −2 (nie mniej niż 0), podpowiedź albo poprawna dopiero druga próba → bez zmian. Kolejne odpowiedzi tego dnia oraz odpowiedzi na elementy z dopełnienia (§5.3), które nie były zaplanowane na dziś, mogą pudełko tylko obniżyć, nigdy podnieść; zapisuj je w logu. Pudełko rośnie więc najwyżej raz dziennie. Stan (`new`, `learning`, `mastered`) wyliczaj jedną funkcją z pudełka i historii; nie zapisuj go w bazie. Element, który kończy sesję w pudełku 0, ma termin na jutro, więc „ta sama sesja” się nie zapętli. Test: 5 poprawnych odpowiedzi w sesji wprowadzającej daje pudełko 1 i termin na jutro.

#### G6. Reguła odblokowania przeczy ANALIZIE (istotne)

**Problem.** §5.2 odblokowuje nową literę albo grupę, gdy elementy bieżącego poziomu są `mastered` „albo co najmniej `learning` z dokładnością ≥ 80% w ostatnich 10 próbach”. Nie ma minimalnej liczby prób: 4 z 4 w dniu wprowadzenia dają 100% i następny krok już nazajutrz, wbrew ANALIZA §2.1 („z co najmniej 2 różnych dni”). „Słaby dzień” (< 60%) jest oceniany po 3–4 zadaniach rozgrzewki. Sesja dodatkowa odblokowana przez rodzica może wprowadzić drugi nowy krok tego samego dnia.

**Propozycja.** Odblokuj następny krok programu dopiero wtedy, gdy każdy wprowadzony element bieżącego poziomu ma co najmniej 80% poprawnych wśród ostatnich (co najmniej 5) pierwszych prób i poprawne odpowiedzi z co najmniej 2 różnych dni. Pierwsza próba to odpowiedź z `attemptNo: 1` (§8). Globalny hamulec: brak nowego kroku, gdy więcej niż 2 wprowadzone elementy z dowolnego poziomu leżą w pudełku 0. Regułę słabego dnia sprawdzaj po rozgrzewce i 2 zadaniach powtórkowych (o ile są) i tylko wtedy, gdy w sesji padło już co najmniej 5 odpowiedzi; w §5.1 przesuń więc nowy krok za te zadania. Sesja dodatkowa zawiera tylko powtórki. Parametry sprawdź w symulacji 30 dni (decyzja 5).

**Uwaga.** Hamulec zamiast warunku, że wszystkie wprowadzone elementy ze wszystkich poziomów muszą spełniać kryteria, sprawia, że jedna uporczywie mylona para (np. B i D) nie zamrozi całego programu.

#### G7. Brak kolejności i definicji „nowego elementu” (istotne)

**Problem.** §5.1 pozwala na jeden nowy element na sesję: `E1_INTRO_LETTER` „lub pierwsze `E4_BLEND` z nową sylabą”. Jeśli każda sylaba zużywa ten limit, sam poziom 2 (2 litery i 11 sylab) zajmie kilkanaście sesji, a całe MVP (ok. 100 liter i sylab) co najmniej ok. 100 dni. Kolejność na poziomie nie jest zapisana: litery przed sylabami czy na przemian, która sylaba po MA, w jakiej kolejności sześć liter poziomu 5. Słowa nie mają ćwiczenia wprowadzającego, więc nic nie zmienia ich stanu z `new`.

**Propozycja.** Dodaj do `curriculum.ts` jawną, uporządkowaną listę `introductionSequence`. Spółgłoskę wprowadzaj razem z jej rodziną sylab (M → MA, MO, MU, ME, MI, MY) jako jeden krok programu, przez E4; to odpowiada „paradygmatom sylab” metody (Cieszyńska-Rożek 2024). W jednej sesji do powtórek trafiają 2–3 sylaby z rodziny, kolejne w następnych sesjach. Słowo staje się dostępne samo, gdy wszystkie jego grafemy i sylaby są wprowadzone; nie zużywa limitu. Litery oznaczone przez rodzica jako znane (Z4) od razu dostają `ItemProgress` jako wprowadzone (G16), więc silnik je pomija; kolejność listy się nie zmienia. Silnik zawsze bierze pierwszy niewprowadzony krok.

**Uwaga.** Kolejność z tabeli §6 to rozsądny punkt wyjścia. Otwarta zostaje kwestia tempa (decyzja 5).

#### G8. Zimny start: pierwsze sesje nie spełniają własnych reguł (istotne)

**Problem.** Przez pierwsze dni nic nie jest `mastered` (to wymaga co najmniej 2 dni, a po zmianie z G5 co najmniej 3), więc rozgrzewka z §5.1 nie ma z czego korzystać. Pierwsza samogłoska nie ma znanego dystraktora w E2, a pierwsza sylaba w pytaniu „Gdzie jest MA?” z E4. Poziom 0 to tylko E0 z 5 słowami: sesja 12 zadań łamie regułę, że typ ćwiczenia „nie powtarza się więcej niż 3× z rzędu”, a dziecko uczy się 5 odpowiedzi na pamięć. Nic nie mówi, kiedy poziom 0 się kończy.

**Propozycja.** Rozgrzewka: gdy nic nie jest opanowane, bierz wprowadzone elementy z najwyższego pudełka; gdy nic nie jest wprowadzone, pomiń rozgrzewkę. Dystraktory tylko ze znanych elementów, nigdy z nieuczonych liter. Gdy znanych jest za mało, wybierz typ ćwiczenia, który ich nie potrzebuje (E2 od drugiej samogłoski, pytanie w E4 od drugiej sylaby). Wczesne sesje mogą mieć mniej niż 12 zadań. Reguła różnorodności („nie powtarza się więcej niż 3× z rzędu”) to miękka preferencja, nie twardy limit. E0 to ścieżka poboczna (1–2 zadania na sesję), która nie blokuje poziomu 1; zapisz warunek jej końca, np. ≥ 80% w 3 sesjach. E3 dopuść od poziomu 1 ze słowami `cue` zaczynającymi się samogłoską (OKO, UCHO, IGŁA).

#### G10. ANALIZA powołuje się na metodę sylabową, SPEC uczy głosek (drobne)

**Problem.** ANALIZA (§1, punkt 2) pisze o ścieżce sylabowej: „To rdzeń metody symultaniczno-sekwencyjnej”. Autorka metody pisze: „Dzieci nie powinny poznawać pisma metodami analitycznymi, uczyć się nazw liter i głoskowania” (Cieszyńska-Rożek 2024). SPEC ma ćwiczenia głoskowe: E0, E1 i E2 dla spółgłosek oraz E4 („mmm… aaa… MA”). Spółgłosek zwartych (P, T, K, B, D, G) ani C nie da się wydłużyć. Link do materiału przedszkolnego z Łodzi (pm109lodz) w źródłach ANALIZY zwraca błąd 404.

**Propozycja.** Zostaw podejście hybrydowe: ścieżka sylabowa plus ćwiczenia głoskowe. Przeredaguj punkt 2 w ANALIZA §1 na „inspirowana metodą symultaniczno-sekwencyjną”, dopisz, że aplikacja dodaje ćwiczenia głoskowe, i podmień martwy link. W E4 odtwarzaj wydłużoną głoskę („mmm… aaa…”) tylko dla spółgłosek ciągłych z §7.2 (M, L, S, W, Z, F, R, N, J, H). Przy pozostałych spółgłoskach MVP (P, T, K, B, D, G, C) pokaż animację, ale odtwórz tylko sylabę.

**Uwaga.** ANALIZA przypisuje metodzie tylko ścieżkę (samogłoski → sylaby otwarte → słowa), co zgadza się ze źródłem. §7.2 już każe nagrywać „p” krótko, nie „py”. Wariant tylko sylabowy pozostaje opcją (decyzja 6).

#### G11. Listy sylab na poziom (drobne)

**Problem.** §6 sprawdza, czy sylaby słowa są „w liście sylab etapu ≤ N”, ale podaje tylko „Przykładowe sylaby”. Lista generowana ze znanych liter po cichu zdecyduje o trudności: dopuści zbitki spółgłosek (KRO-WA, ZE-BRA) i sylaby miękkie (SI, ZI, NI). Nie wiadomo, czy wolno używać sylab z samej samogłoski (O-KO) i czy kafelek „O” to `letter:o`, czy `syl:o`.

**Propozycja.** Zapisz listę sylab każdego poziomu ręcznie, jako dane; ta sama lista posłuży jako lista nagrań z §7.2. Sylaba z samej samogłoski wskazuje na element tej samogłoski. Napisz wprost: w MVP nie ma zbitek spółgłosek albo pojawiają się dopiero od poziomu 5. Rekomendacja: bez zbitek, bo żadne słowo do czytania ze szkicu §6 ich nie wymaga. Podział każdego słowa na sylaby wpisz ręcznie i testuj, że sylaby składają się z powrotem w słowo. AUTO zostaje wyłącznie słowem `cue` (wymowa `awtɔ`).

**Uwaga.** Kolumna w §6 nazywa się „Przykładowe sylaby”, a tabela to „szkic”, więc brak sylab potrzebnych słowom z tabeli (np. WE w ROWERY, ZA w KOZA) nie jest sprzecznością. Brakuje decyzji, nie danych.

#### G12. Wielkość liter oraz C i G na jednym poziomie (drobne)

**Problem.** Ustawienia (§3.5, Z5) pozwalają od pierwszego dnia na małe litery albo „obie”, ale postęp nie rozróżnia wielkości liter. Po przełączeniu nowe kształty b, d i p uchodzą za opanowane. ANALIZA §2.1 pokazuje pary „A a” od swojego etapu 5, a SPEC §11 przenosi to za MVP. C i G wyglądają podobnie jako wielkie litery, a obie są na poziomie 5.

**Propozycja.** MVP tylko z wielkimi literami; ukryj przełącznik wielkości liter. Zanim dodasz małe litery, śledź każdy kształt jako osobny element (np. `glyph:B` i `glyph:b`) z tą samą głoską, własnym wprowadzeniem i powtórkami. Nie wprowadzaj C i G bezpośrednio po sobie i nie używaj ich jako dystraktorów dla siebie nawzajem, dopóki obie nie są opanowane. Autorka metody zaleca małym dzieciom „tylko majuskuły” (Cieszyńska-Rożek 2024).

**Uwaga.** Zasada z §6 mówi o parze U/Y „przy małych literach”, więc poziom 1 jest z nią zgodny w domyślnym trybie wielkich liter.

#### G13. Dystraktory w E7 i pary liczby pojedynczej i mnogiej (istotne)

**Problem.** Przy losowych dystraktorach E7 da się rozwiązać po pierwszej literze (KOTY, RYBA, NUTA), więc to nie jest „prawdziwe czytanie” z ANALIZA §2.2. Pary KOT/KOTY, LIS/LISY, BANAN/BANANY i ROWER/ROWERY mają w §6 ten sam obrazek, a 🐱 to w Unicode „cat face”, czyli jeden kot. §5.3 celowo bierze mylone pary na dystraktory, więc dwa identyczne obrazki w jednym zadaniu są prawdopodobne.

**Propozycja.** Dystraktory w E7 mają, gdzie to możliwe, ten sam pierwszy grafem albo pierwszą sylabę co cel (KOTY, KOZA, KORONA), nigdy ten sam obrazek ani ten sam rdzeń słowa. Pary liczby pojedynczej i mnogiej dostają rozróżnialne obrazki (liczba mnoga jako 2–3 kopie emoji) albo nigdy nie występują w jednym zadaniu. Ten sam cel i ta sama pozycja poprawnej odpowiedzi nie powtarzają się w kolejnych zadaniach.

**Uwaga.** Gdy poziom ma tylko kilka słów, nie zawsze znajdziesz dystraktory o tym samym pierwszym grafemie. Potrzebna reguła awaryjna, np. E7 nie jest planowane dla słowa bez dwóch pasujących dystraktorów.

#### G14. Niejednoznaczne lub brakujące obrazki (drobne)

**Problem.** W E7 obrazek jest odpowiedzią, więc sam musi nazywać słowo. Nazwy Unicode ze szkicu §6 to: 🐆 leopard, 🪆 nesting dolls, 🌲 evergreen tree, ☀️ sun, 💧 droplet, 👩 woman, 👨 man. Dziecko powie „lampart”, „matrioszka”, „choinka”, „słońce”, „kropla”, „pani”, „pan”. OpenMoji 17.0.0 nie ma pumy, zwykłej lalki, lasu ani lata, a „ekran” nie ma jednoznacznego obrazka. Zupa jest: 🍲 i 🍜 mają w danych OpenMoji tag „soup”.

**Propozycja.** Wymień PUMA, LAS, LATO i słowo-klucz EKRAN. Dodaj pole `e7Eligible` dla słów, których obrazek 5-latek nazwie bez pomocy; sprawdź to z dzieckiem. ZUPA 🍲, WODA 💧, MAMA i TATA mogą zostać w E3 i E6, gdzie słowo pada w nagraniu.

**Uwaga.** §6 już każe dobierać słowa, „dla których istnieje jednoznaczny obrazek OpenMoji”, i nazywa tabelę szkicem, więc to poprawka danych, nie nowa reguła.

#### G15. Powtórki w obrębie sesji i kolejność zaległych elementów (istotne)

**Problem.** Reguła „0 → ta sama sesja” z §5.3 nie ma minimalnego odstępu ani limitu powtórzeń w sesji. Element, który dziecko ciągle myli, może zająć dużą część 12 zadań; to pętla frustracji. Natychmiastowe powtórki zawyżają też dokładność „w ostatnich 10 próbach” (§5.2). Sortowanie zaległych rosnąco po pudełku odsuwa elementy z wysokich pudełek po przerwach (weekend, wakacje); rozgrzewka z §5.1 bierze elementy opanowane, ale nie mówi, które. Lista „najczęstsze pomyłki” w panelu (§3.5) nie ma okna czasowego, więc dawno poprawione błędy zostają na jej górze.

**Propozycja.** Element pojawia się w sesji najwyżej 3 razy (nowy element do 5 razy, rozłożony w sesji), z co najmniej 2 innymi zadaniami między powtórzeniami. Po drugim błędzie w sesji element wraca dopiero jutro, a następne zadanie jest łatwe. Rozgrzewka bierze najpierw najbardziej zaległe elementy opanowane. Pomyłki licz z ostatnich 14 dni.

#### G16. Uzupełnienia modelu danych z §8 (drobne)

**Problem.** `extraSessionToday` nie ma daty, więc nigdy się nie zeruje. Nie wiadomo, który element aktualizuje każde ćwiczenie (E4: sylabę czy litery? E6: słowo czy sylaby?) ani jak `knownLetters` wpływa na `ItemProgress`. `SessionRecord` ma jedno pole `sticker`, a §3.4 daje drugą naklejkę za opanowaną literę; opanowanie można stracić i zdobyć ponownie. Zapisany `state` może rozjechać się z `box` (G5). §7.2 zakłada `audio/mp4` na Safari, a Safari od wersji 18.4 nagrywa też WebM.

**Propozycja.** Zamiast flagi zapisuj `extraSessionDate: string | null`. Dopisz tabelę: E1 nie aktualizuje niczego, E2 i E3 literę, E4 i E5 sylabę, E6 i E7 słowo, E0 głoskę (nowy `ItemKind`: `'phoneme'`). `knownLetters` zastosuj raz, zapisując `ItemProgress` tych liter. Rozróżnij naklejki za sesję i za literę; `masteredAt` ustawiaj tylko raz, żeby naklejka za literę się nie powtórzyła. Nagranie zapisuj nie jako Blob (§7.2, §8), lecz jako `{ bytes: ArrayBuffer, mimeType, durationMs }`; `mimeType` weź z `recorder.mimeType` albo `blob.type`, nie zakładaj formatu. Blob twórz tylko na chwilę, np. przy eksporcie: `new Blob([bytes], { type: mimeType })`. Powód: według WebKit 235687 (zgłoszenie wciąż otwarte, potwierdzone na iOS 13.7–15.2) Blob odczytany z IndexedDB i zapisany ponownie, np. przy migracji schematu, daje błąd „WebKitBlobResource error 1”. `schemaVersion` §8 już wymaga.

**Uwaga.** Ciszę w nagraniach przycinaj w Web Audio (dane z `AudioBuffer.getChannelData()` zapisane jako WAV w JS), a nie wielowątkowym ffmpeg.wasm, który wymaga nagłówków COOP/COEP; GitHub Pages ich nie ustawi.

### Etap 3 — audio i nagrania

#### G9. Bez nagrań głosek pierwsze ćwiczenia milczą (istotne)

**Problem.** Głoski mają jedno źródło: nagranie rodzica. §7.3 generuje tylko słowa, sylaby i polecenia, §7.1 i §12 zabraniają TTS dla pojedynczych głosek, a ostatni zapas to „cisza + log”. Bez nagrań milczą E0, E1, E2 i fragment „mmm… aaa…” w E4, a na poziomach 0–1 nie ma innych ćwiczeń. Poziom 0 potrzebuje spółgłosek (K, L, M, S, D i dystraktorów), zanim pojawi się jakakolwiek samogłoska. Kryterium 13.7 („zamiast plików domyślnych”) zakłada pliki głosek, których nie ma.

**Propozycja.** Silnik sesji nigdy nie planuje zadania, któremu brakuje potrzebnego dźwięku. Gdy nie da się zaplanować żadnego zadania, zamiast ekranu Start pokaż ekran „poproś rodzica”: obrazek i dźwięk, bez tekstu do czytania. Panel rodzica wymienia brakujące nagrania („nagraj przed następną literką: …”) dla bieżącego i następnego kroku programu. Kreator pierwszego uruchomienia jest opcjonalny. Przeredaguj 13.7 (niżej).

**Uwaga.** SPEC zakłada, że rodzic nagrywa przed startem (Z6). Brakuje zabezpieczenia, nie pomysłu.

#### G19. TTS przeczyta nazwy liter zamiast głosek (istotne)

**Problem.** Głos `pl_PL-gosia-medium` zamienia tekst na głoski przez espeak-ng (w konfiguracji `phoneme_type: espeak`). Test lokalny (espeak-ng 1.52.0): „To jest literka M.” → `…litˈɛrka ˈɛm`, „Mmm jak miś.” → `ˌɛmˌɛmˈɛm jˈak mˈiɕ`, „Y” → `ˈiɡrɛk`, „Znasz już literkę M!” → `…ˈɛm`. Polecenia E1 i E2 z §4, komunikat z §3.4 i pochwała „Tak! To jest M.” z ANALIZA §2.3 złamałyby więc zasadę z §12: „Uczymy głosek, nie nazw liter”.

**Propozycja.** Polecenie dla dziecka to sekwencja kluczy audio: nagrana głoska plus wygenerowana fraza. Na przykład E1 = [`phr:to_jest_literka`, `ph:m`, `phr:jak`, `word:mis`], E2 = [`phr:gdzie_jest`, `ph:m`]. Nigdy nie wysyłaj do TTS tekstu, w którym litera stoi osobno (np. „M”) albo zapisuje wydłużoną głoskę (np. „Mmm”). Dodaj słowom `number: 'sg' | 'pl'` („To jest” albo „To są”). `generate-audio` odrzuca (wyrażeniem regularnym) frazę z osobno stojącą wielką literą, z osobno stojącą małą literą inną niż słowa „a”, „i”, „o”, „u”, „w”, „z” oraz z literą powtórzoną 3 lub więcej razy. Polecenie z §4 „Przeczytaj i pokaż obrazek.” musi przejść. Frazy nie zaczynaj od słowa jednoliterowego, bo na początku zdania zapiszesz je wielką literą i reguła je odrzuci.

**Uwaga.** Piper ma własną kompilację espeak-ng, więc możliwe są drobne różnice. `playSequence()` z §7.1 już pozwala na takie sekwencje; brakuje tylko wymogu.

#### G20. Brak odsłuchu i poprawek plików TTS (drobne)

**Problem.** §7.3 commituje wygenerowane pliki bez odsłuchu i bez sposobu poprawki. espeak-ng czyta DZ jak DŹ: DZWON → `dʑvˈɔn` (poprawnie `d͡zvɔ̃n`), KUKURYDZA → `…ɨdʑa`. Narzędzia się zmieniły: `rhasspy/piper` jest zarchiwizowane, a rozwój trwa w `OHF-Voice/piper1-gpl`. Głos gosia wymaga Piper ≥ 1.5, więc ostatni samodzielny plik binarny (2023.11.14-2) się nie nadaje.

**Propozycja.** `generate-audio` zapisuje manifest audio (`key`, `text`, `phonemes`) i lokalną stronę do odsłuchu, którą rodzic przegląda raz. Poprawki rób osobno dla każdego klucza: inną pisownią albo fonemami w `[[ … ]]`. Opcjonalnie dodaj pole `approved` i test, który odrzuca niezatwierdzone pliki. Przypnij `piper-tts` 1.9.0 i plik głosu; wywołuj `python3 -m piper_tts`.

**Uwaga.** W 1.9.0 moduł `piper` przemianowano na `piper_tts`; stara nazwa (`python -m piper`) jeszcze działa z ostrzeżeniem i zniknie w 2.0. W MVP ryzyko jest małe: słowa z DZ są po MVP, a espeak-ng zamienia przykładowe sylaby z §6 (MA…FO) na poprawne głoski.

#### G21. Odtwarzanie dźwięku na iOS i pliki offline (istotne)

**Problem.** §2 zostawia wybór między Howlerem a własnym wrapperem, a iOS ma pułapki. W trybie cichym Web Audio milknie (WebKit 237322), bo `AudioContext` domyślnie działa w sesji „ambient”. Starsze wersje iOS nie pozwalały skryptom zmieniać głośności elementów `<audio>` (Apple: „The volume property is not settable in JavaScript”); Safari 26 na iPadOS już na to pozwala. Głośność i cichsze efekty z §7.1 we wszystkich wersjach zapewnia dopiero `GainNode`. Workbox domyślnie prekeszuje tylko js, wasm, css i html: bez dopisania mp3 do wzorców dźwięk nie zadziała offline, a kryterium Etapu 1 („otwiera offline”) i tak przejdzie.

**Propozycja.** Napisz mały moduł Web Audio: jeden `AudioContext`, każdy plik dekodowany raz (`decodeAudioData`) i trzymany w pamięci, osobne `GainNode` dla głosu i efektów, bez elementów `<audio>`. Przed pierwszym dźwiękiem ustaw `navigator.audioSession.type = "playback"`, na czas nagrywania `"play-and-record"`; mikrofon zatrzymuj po każdym nagraniu. Dopisz `mp3` do `workbox.globPatterns` (svg, png i woff2 już tam są) i test, że każdy klucz audio i obrazka z treści jest w prekeszu. Pliki większe niż 2 MiB wymagają podniesienia `maximumFileSizeToCacheInBytes`, inaczej build się nie uda.

**Uwaga.** Howler też domyślnie używa Web Audio, więc własny moduł wynika z potrzeby kontroli nad `audioSession` i wznawianiem po przerwach, a nie z wieku biblioteki.

#### G22. Trwałość danych na iPadzie i kopia zapasowa (istotne)

**Problem.** Nagrania rodzica i postęp istnieją tylko w IndexedDB tabletu. Na iOS aplikacja z ekranu początkowego nie dzieli danych z Safari: „Home Screen apps are created as isolated entities without shared state with the browser” (WebKit 181849). Nagrania zrobione w karcie Safari nie pojawią się w zainstalowanej aplikacji. Eksport i import są dopiero w Etapie 7, a nagrywanie w Etapie 3. Nie wiadomo, czy „reset postępu” kasuje nagrania.

**Propozycja.** Etap 1 już prosi o `persist()` i ostrzega w karcie Safari. W Etapie 3 na iOS i iPadOS poza zainstalowaną aplikacją zablokuj nagrywanie i sesje dziecka; na innych systemach pokaż tylko wskazówkę, a dla programisty dodaj przełącznik obejścia. Przenieś do Etapu 3 eksport i import z nagraniami (domyślnie włączonymi). Na iOS udostępnij plik przez Web Share API (od iOS 15), a gdy to nie działa, pobierz go; sprawdź to na tablecie. Import zastępuje postęp i scala nagrania po potwierdzeniu rodzica. Reset nigdy nie kasuje nagrań ani ustawień. Nagrywaj najpierw w `audio/mp4` (AAC), jeśli `MediaRecorder.isTypeSupported()` na to pozwala: taki plik najłatwiej przenieść między iPadem a Androidem.

**Uwaga.** Izolacja dotyczy tylko iOS i iPadOS. Na Androidzie zainstalowana aplikacja dzieli dane z kartą Chrome.

#### G23. Kryterium „brak żądań sieciowych” i zapasowy Web Speech (drobne)

**Problem.** Kryterium 13.8 („Brak jakichkolwiek żądań sieciowych po instalacji”) przeczy §9: aktualizacja service workera wymaga żądań do własnego adresu, a §9 zabrania tylko żądań zewnętrznych. Zapasowy Web Speech z §7.1 może wysłać tekst poza urządzenie: głos z `localService = false` to „a remote speech synthesizer service” (MDN). Chrome na Androidzie może przejść na głos angielski.

**Propozycja.** Usuń Web Speech z łańcucha źródeł: brak potrzebnego dźwięku oznacza, że zadanie nie trafia do sesji (G9). Przeredaguj 13.8 (niżej). CSP i test Playwright, który zgłasza każde żądanie poza adres aplikacji, są już w Etapie 1.

#### G24. Kolejność etapów realizacji w §11 (drobne)

**Problem.** Kryterium Etapu 3 („słyszy ją w ćwiczeniu”) wymaga ćwiczeń z Etapu 4. E0 (jedyne ćwiczenie poziomu 0) i E4 (wprowadza sylaby) przychodzą dopiero w Etapie 5, więc build z Etapu 4 nie przeprowadzi dziecka dalej niż przez samogłoski. Eksport jest w Etapie 7. Limit jednej sesji dziennie z Etapu 4 blokuje wielokrotne testowanie, dopóki w Etapie 7 nie pojawi się odblokowanie przez rodzica.

**Propozycja.** Kryterium Etapu 3: nagrane „a” odtwarza się przez `play(key)` z modułu `src/audio/` na ekranie testowym, a panel wymienia brakujące nagrania. W Etapie 3 dodaj do tymczasowego panelu rodzica minimalny ekran nagrań oraz eksport i import (G22). Zapisz, że build Etapu 4 obejmuje tylko samogłoski, albo przesuń E4 wcześniej; skoro według G7 spółgłoski wchodzą przez E4, lepsze jest przesunięcie. Dodaj przełączniki daty i limitu dziennego dostępne tylko w trybie deweloperskim (`import.meta.env.DEV`).

### Etap 4–5 — sesja i ćwiczenia

#### G25. Przerwy, bezczynność i limit czasu sesji (drobne)

**Problem.** Limit „6 / 10 min” z §5.1 liczy czas zegarowy, więc liczy się też czas z aplikacją w tle albo z wygaszonym ekranem. Po powrocie dziecko może trafić prosto na nagrodę. Nie wiadomo, czy porzucona sesja (bez `endedAt`) to „dzisiejsza sesja” z §3.1. Sformułowanie „bieżące zadanie się kończy” można czytać jako „dokończ” albo „przerwij”, a „przerwij” kłóci się z regułą „Zakończenie zawsze łatwym zadaniem”. Na iOS `AudioContext` po powrocie z tła bywa w stanie „interrupted” albo milczy mimo stanu „running”, a dźwięk uruchomiony bez dotknięcia podlega regułom autoodtwarzania.

**Propozycja.** Licz tylko aktywny czas, gdy aplikacja jest widoczna. Sesja liczy się po pokazaniu nagrody, a niedokończona wraca tego samego dnia. Po powrocie z tła pokaż ekran „▶ Sówka czeka”: jego dotknięcie wznawia dźwięk i powtarza polecenie. Po przekroczeniu limitu dziecko kończy bieżące zadanie i od razu dostaje nagrodę; reguła „Zakończenie zawsze łatwym zadaniem” wtedy nie obowiązuje. Licznik bezczynności uruchamiaj dopiero po zakończeniu polecenia.

#### G27. Rozmiar sesji i liczba typów ćwiczeń (drobne)

**Problem.** §1 zapowiada sesję „z 3–4 ćwiczeń” i „6 typów ćwiczeń”, ANALIZA §3 – „3–4 krótkie zadania”, a §5.1 – 12 albo 20 zadań. §4 definiuje 8 typów (E0–E7). Nie wiadomo, czym jest jedno zadanie: czy liczy się E1 i czy pokaz w E4 z pytaniem to jedno zadanie.

**Propozycja.** Zadanie to jeden element docelowy, na który dziecko odpowiada raz; E1 liczy się jako jedno zadanie, pokaz i pytanie w E4 także. Sesja to 12 albo 20 zadań z 3–4 typów ćwiczeń (wczesne sesje mogą być krótsze, G8). Popraw w §1 „6 typów ćwiczeń” na „8 typów ćwiczeń (E0–E7)”, a w ANALIZA §3 zmień „3–4 krótkie zadania” na „12 albo 20 krótkich zadań”.

#### G28. Czas informacji zwrotnej (drobne)

**Problem.** Dźwięk sukcesu (ok. 0,3 s), nagranie elementu (0,5–1 s) i pochwała (ok. 1 s) trwają razem ok. 2–2,5 s, a §4 przechodzi dalej po ok. 1,2 s. Nowy dźwięk przerywa poprzedni (§7.1), więc dziecko rzadko usłyszy pochwałę do końca. ANALIZA §2.3 daje na informację zwrotną 1–2 s.

**Propozycja.** Przechodź dalej, gdy skończy się sekwencja z `playSequence()`, plus ok. 300 ms, najpóźniej po 2 s. Element odtwarzaj zawsze, pochwałę co 2–3 poprawne odpowiedzi. Dotknięcie ekranu w trakcie informacji zwrotnej pomija jej resztę.

#### G29. Szczegóły interakcji w E6, E4 i E0 (drobne)

**Problem.** E6 nie mówi, co się dzieje po upuszczeniu sylaby w złym miejscu, jak pokazać powtórzone sylaby (MAMA) ani jak „ułożyć” jednosylabowe słowa z poziomu 5 (KOT, DOM, NOS). E4 każe przeciągać, a ANALIZA §4 dopuszcza przeciąganie tylko w „Ułóż słowo”. W E0 dziecko wybiera i potwierdza ✓ identyczne przyciski z głośnikiem.

**Propozycja.** E6: kafelki to sylaby słowa (powtórzone jako osobne kafelki) plus jeden błędny, gdy słowo jest w pudełku 2 lub wyższym. Złe upuszczenie odsyła kafelek, odczytuje go i liczy się jako pierwszy błąd; po drugim pulsuje poprawny kafelek. Słowa jednosylabowe układaj z kafelków liter albo pomiń w E6; przy pominięciu sylaby zamknięte potrzebują innego ćwiczenia wprowadzającego (M5). E4: główną akcją jest dotknięcie strzałki, przeciąganie jest opcjonalne. E0: po poleceniu opcje odtwarzają się po kolei, a odtwarzany przycisk się podświetla; potem jedno dotknięcie to odpowiedź, bez ✓. Dotknięcia, zanim wybrzmią wszystkie opcje, nie liczą się jako odpowiedź. Przyciski różnią się kolorem albo zwierzątkiem, a 🔊 powtarza polecenie i opcje.

### Etap 7–8 — panel rodzica, personalizacja i odbiór

#### G26. Kryteria akceptacji, których nie da się sprawdzić (drobne)

**Problem.** 13.3 („5–10 minut”) kłóci się z długością „krótka” (12 zadań): szybkie dziecko skończy je w mniej niż 5 minut. 13.2 to jedna subiektywna obserwacja bez procedury. 13.1 wymaga obu platform, a Z3 mówi, że tablet nie jest znany. Test do 13.4 sprawdza tylko statyczną listę słów. „Sensowny postęp” w Etapie 2 nie ma granic. Lighthouse 12.0.0 usunął kategorię PWA, więc „audyt Lighthouse PWA” z Etapu 8 nie istnieje. Desktopowy WebKit w Playwright nie zastąpi iPada: service worker w nim działa (`e2e/update.spec.ts`), ale trybu samolotowego, instalacji i prawdziwego dotyku nie da się w nim sprawdzić.

**Propozycja.** Nowe brzmienie zawiera rozdział „Proponowane brzmienie kryteriów akceptacji”.

#### G30. Imię dziecka i słowa osobiste (drobne)

**Problem.** Powitanie „Cześć, {imię}!” z §3.1 potrzebuje nagrania imienia, którego nic nie dostarcza: nie ma backendu, imię nie może trafić do publicznego repozytorium, a Web Speech odpada (G23). `personalWords` nie mają obrazka, którego wymagają E6 i E7. Reguła z §6 („wszystkie ich litery są `mastered`”) przepuści imiona ZOSIA i KASIA, choć SI to tu jedna głoska (espeak-ng: `zˈɔɕa`, `kˈaɕa`).

**Propozycja.** Dodaj do listy nagrań slot na imię dziecka (`rec:child_name`): nigdy z TTS, nigdy w repozytorium; bez nagrania powitanie pomija imię. Słowa osobiste dostają obrazek (zdjęcie od rodzica zapisane na tablecie albo wybrane emoji), klucz nagrania i te same reguły grafemów (G1, G2) co słowa z programu. Gdy słowa nie da się jeszcze przeczytać, pokaż rodzicowi „dostępne od poziomu X”.

#### G31. Bramka rodzica słabnie, gdy dziecko uczy się czytać (drobne)

**Problem.** §3.5 proponuje zadanie „dotknij liczby 7” z liczbami zapisanymi słownie. JEDEN składa się z liter z poziomów 1–5, czyli z MVP, a DWA wymaga tylko zbitki spółgłosek. SPEC nie mówi, czy słowem jest polecenie, czy odpowiedzi. Przy 4 opcjach losowe dotknięcie trafia raz na cztery.

**Propozycja.** Polecenie podawaj słowem, odpowiedzi cyframi. Używaj liczebników z literami, których MVP nie uczy: PIĘĆ, SZEŚĆ, DZIEWIĘĆ (Ę, Ś i Ć wchodzą dopiero na poziomie 6). TRZY, CZTERY, SIEDEM i OSIEM też mają grafemy spoza MVP (RZ, CZ, SI), ale składają się wyłącznie z liter MVP, więc chronią słabiej. Po błędzie zablokuj bramkę na 30 s i wylosuj nowe pytanie. Przejrzyj bramkę po poziomach 6–7.

## Dodatkowe luki (M1–M6)

- **M1. Pierwsze uruchomienie z internetem przed testem offline (Etap 1, rozwiązane).** Aplikacja dodana do ekranu początkowego iOS startuje z własną, pustą pamięcią; nie zakładaj, że przejmie service workera i cache z karty Safari. Instrukcja z Etapu 1: uruchom zainstalowaną aplikację z internetem, poczekaj, aż panel rodzica (zakładka „O aplikacji”) pokaże „gotowe”, dopiero potem włącz tryb samolotowy. Wystarcza jedno uruchomienie. Dotyczy kryterium Etapu 1, §9 i 13.1.
- **M2. Szczypanie na iOS (Etap 1, rozwiązane).** Safari od iOS 10 ignoruje `user-scalable=no`, więc „meta viewport” z §9 nie wystarczy. Etap 1 blokuje gesty w skrypcie (`gesturestart` i pokrewne) oraz przez `touch-action`. Sprawdź to w zainstalowanej aplikacji, bo zachowanie trybu `standalone` nie jest udokumentowane.
- **M3. Ustawienia mikrofonu (Etap 3).** §7.2 nie określa ograniczeń `getUserMedia`. Wyłącz `echoCancellation`, `noiseSuppression` i `autoGainControl` tam, gdzie się da. Tłumienie szumu „automatically filters the audio to remove background noise” i może zniekształcić wydłużone „sss”, „fff” i „hhh” oraz ich głośność. Sprawdzaj nagrania odsłuchem.
- **M4. Jeden głos w E4 (Etap 5).** Przy łańcuchu źródeł z §7.1 „zjeżdżalnia” odtwarza nagrane przez rodzica „mmm… aaa…”, a potem sylabę z TTS, jeśli rodzic jej nie nagrał. Głos zmienia się w połowie łączenia. Uruchamiaj E4 tylko dla sylab nagranych przez tę samą osobę i dopisz je do listy wymaganych nagrań.
- **M5. Sylaby zamknięte bez ćwiczenia wprowadzającego (Etap 2 i 5).** E4 obsługuje tylko spółgłoskę z samogłoską, a E6 nie ułoży słowa jednosylabowego. Sylaby zamknięte i słowa KOT, DOM, NOS z poziomu 5 trafiają więc od razu do E7. Zdefiniuj ćwiczenie, które je wprowadza, zanim E7 każe je przeczytać, np. E6 z kafelkami liter (G29).
- **M6. Koniec przygody (Etap 2 i 6).** SPEC nie mówi, co się dzieje, gdy wszystkie kroki programu MVP są już wprowadzone: nie ma czego odblokować, a mapa dochodzi do ostatniej wyspy. Dodaj jawny stan „koniec przygody”: silnik daje tylko powtórki, mapa pokazuje ostatnią wyspę jako zdobytą, panel rodzica o tym informuje. Stan obowiązuje, dopóki nie powstaną poziomy 6–8.

## Decyzje do podjęcia przez właściciela projektu

1. **Pod jakim adresem (origin) ma działać aplikacja?** Rekomendacja: pod osobnym originem tylko dla tej aplikacji, ustalonym przed pierwszym nagraniem. Najlepiej własna subdomena, np. `czytanie.<twoja-domena>.pl`, ustawiona w repozytorium aplikacji (wariant A w `docs/HOSTING.md`). Bez kosztów: organizacja GitHub założona tylko dla aplikacji i repozytorium `<org>.github.io` z `BASE_PATH=/` (wariant B). Adres `https://<użytkownik>.github.io/<repo>/` (wariant C) wybierz tylko wtedy, gdy to konto nie opublikuje innych stron Pages i nigdy nie ustawi domeny na stronie użytkownika. Jeśli repozytorium ma być prywatne i darmowe, użyj Cloudflare Workers: GitHub Free publikuje Pages tylko z publicznego repozytorium. **Stan (2026-12-22):** właściciel wybrał obecny adres, czyli wariant C, choć na tym koncie są inne strony. Zasady, które to wyrównują, są w `docs/HOSTING.md`, rozdział 2.
2. **Czy kupić domenę?** Rekomendacja: tak, jeśli aplikacja ma służyć latami albo hosting może się zmienić; przeprowadzka będzie wtedy zmianą DNS, a dane na tablecie zostaną. Wybierz raz (subdomena, apex albo `www`) i nigdy tego nie zmieniaj. Zweryfikuj domenę w GitHub i pilnuj jej odnowienia: przejęta domena pozwoliłaby cudzemu kodowi odczytać nagrania. Bez domeny wystarczy darmowy osobny origin i regularny eksport. **Stan (2026-12-22):** bez własnej domeny; ustawiona później zmieniłaby adres.
3. **Który głos Piper?** Rekomendacja: zostań przy `pl_PL-gosia-medium`. Jego model bazowy pochodzi ze zbioru Hi-Fi TTS (CC BY 4.0), więc w „O aplikacji” i `CREDITS.md` wymień Hi-Fi TTS, Piper i głos. Jeśli nie chcesz obowiązku atrybucji, wybierz `pl_PL-darkman-medium` albo `pl_PL-mc_speech-medium` (cały łańcuch CC0). Nigdy nie używaj `pl_PL-mls_6892-low` (zbiór niekomercyjny w łańcuchu, osłabione ą i ę) ani `pl_PL-bass-high` (łańcuch lessac, nieudokumentowane dane).
4. **Czy MVP ma używać tylko wielkich liter?** Rekomendacja: tak. W MVP ukryj przełącznik wielkości liter z §3.5 (Z5). Małe litery dodaj po MVP jako osobne elementy z własnym wprowadzeniem i powtórkami (np. `glyph:b` obok `glyph:B`), bo opanowanie B nie znaczy, że dziecko rozpoznaje b (G12). **Stan:** przyjęte domyślnie w Etapie 2; po MVP doszły małe litery, tak jak w rekomendacji.
5. **Jakie tempo nowych kroków programu?** Rekomendacja: spółgłoska z rodziną sylab jako jeden krok, czyli ok. 25 kroków w MVP (23 litery i sylaby zamknięte) zamiast ok. 100 nowych elementów (G7). Najwyżej jeden nowy krok na sesję. Odblokowanie, gdy każdy wprowadzony element bieżącego poziomu ma co najmniej 80% poprawnych wśród ostatnich (co najmniej 5) pierwszych prób i poprawne odpowiedzi z co najmniej 2 różnych dni. Hamulec, gdy więcej niż 2 elementy leżą w pudełku 0. Sesja dodatkowa tylko z powtórkami (G6). Sprawdź te wartości symulacją 30 dni w Etapie 2 i skoryguj po pierwszych tygodniach z dzieckiem. **Stan:** przyjęte domyślnie w Etapie 2, z czterema odstępstwami opisanymi w „Co zmieniono w Etapie 2”.
6. **Jak opisać metodę?** Rekomendacja: zostaw podejście hybrydowe i zmień punkt 2 w ANALIZA §1 na „inspirowana metodą symultaniczno-sekwencyjną”, z dopiskiem o ćwiczeniach głoskowych (G10). Wariant tylko sylabowy zmniejsza liczbę nagrań, ale zmienia E0, E2, E3 i E4.
7. **Czy przenieść eksport i import do Etapu 3?** Rekomendacja: tak, z nagraniami włączonymi domyślnie. Nagrywanie zaczyna się w Etapie 3, a eksport to jedyna kopia zapasowa i jedyna droga przy zmianie adresu albo tabletu (G22). **Stan:** przyjęte domyślnie.
8. **Jaka ma być bramka rodzica?** Rekomendacja: przytrzymanie przez 3 s (jest od Etapu 1) plus zadanie. Polecenie to liczebnik z literami spoza MVP (np. PIĘĆ, SZEŚĆ), odpowiedzi to cyfry; po błędzie bramka blokuje się na 30 s i losuje nowe pytanie (G31).

## Proponowane brzmienie kryteriów akceptacji

- **13.1.** Na tablecie rodziny (iPad albo Android) aplikacja instaluje się na ekranie początkowym. Po jednym uruchomieniu z internetem (panel rodzica pokazuje „gotowe”) działa w trybie samolotowym. Test na drugim systemie jest opcjonalny.
- **13.2.** W 3 sesjach, w 3 różne dni, dziecko samo przechodzi od Startu do naklejki. Dorosły siedzi obok i milczy; liczymy jego interwencje. Kryterium jest spełnione przy 0 interwencji. Przed testem rodzic nagrał wymagane głoski.
- **13.3.** Mediana aktywnego czasu z co najmniej 5 prawdziwych sesji wynosi 4–10 minut. Licz dopiero po ok. 15 sesjach: w pierwszych dwóch tygodniach sesje trwają 1–4 minuty, bo materiału jest mało (G8). Sesja kończy się sama, a limit aktywnego czasu ma test jednostkowy. Przy ustawieniu „Jedna dziennie” druga sesja tego dnia wymaga odblokowania przez rodzica i zawiera tylko powtórki (domyślnie limitu sesji nie ma).
- **13.4.** Żaden napis pokazany dziecku (słowo, kafelek sylaby, dystraktor, słowo osobiste) nie zawiera grafemu, którego dziecko jeszcze nie poznało. Sprawdza to test oparty na właściwościach (property-based) na losowych stanach postępu, z podziałem na grafemy i regułami miękkiego „i” (G1, G2).
- **13.7 (G9).** Rodzic może nagrać wszystkie głoski i sylaby MVP. Aplikacja używa nagrania rodzica zawsze, gdy istnieje, i nie planuje zadania, dla którego brakuje dźwięku: głoski zawsze z nagrania rodzica, sylaby w E4 też (M4), a pozostałe sylaby, słowa i polecenia z nagrania albo z pliku wygenerowanego.
- **13.8.** Aplikacja nie wysyła żądań do innych serwerów. Po pierwszym uruchomieniu z internetem (panel rodzica pokazuje „gotowe”) łączy się z własnym adresem tylko przy aktualizacji service workera i manifestu: sprawdza i pobiera nową wersję. Pilnują tego CSP i test Playwright, który zgłasza każde żądanie poza adres aplikacji.
- **Etap 2, symulacja 30 dni (zamiast „sensowny postęp”).** Przy 85% poprawnych odpowiedzi: najwyżej jeden nowy krok programu dziennie, żadne odblokowanie przed spełnieniem warunków z G6, wprowadzone co najmniej samogłoski oraz M i L. Przy 60%: nowy krok nie pojawia się w sesji, w której przed nim padło co najmniej 5 odpowiedzi, a poprawnych było mniej niż 60%.
- **Etap 8, zamiast „audyt Lighthouse PWA”.** (1) Playwright w Chromium: pola manifestu, service worker kontroluje stronę, przeładowanie offline działa, prekeszowany plik pobiera się offline, lista przeszkód w instalacji jest pusta (pełne Chromium). (2) Panel Application w Chrome DevTools: Manifest (sekcja Installability), Service Workers, Cache Storage. (3) Lista kontrolna na tablecie: instalacja, uruchomienie z internetem aż do „gotowe”, tryb samolotowy, dźwięk w trybie cichym, nakładka w pionie, zablokowane gesty.

## Źródła

Program, treści i obrazki:

- G1, G19 – konfiguracja głosu `pl_PL-gosia-medium` (fonemizator espeak): <https://huggingface.co/rhasspy/piper-voices/raw/main/pl/pl_PL/gosia/medium/pl_PL-gosia-medium.onnx.json>
- G2 – ZPE, zmiękczenie przez „i”: <https://zpe.gov.pl/a/miekka-czy-twarda/D6q9XG9UT>
- G7, G10, G12 – J. Cieszyńska-Rożek, Studia Logopaedica 8 (2024): <https://studialogopaedica.uken.krakow.pl/article/download/11599/10453/42290>
- G13, G14 – Unicode, emoji-test.txt: <https://unicode.org/Public/emoji/latest/emoji-test.txt>
- G14, stos – OpenMoji: <https://github.com/hfg-gmuend/openmoji>, <https://github.com/hfg-gmuend/openmoji/releases/tag/17.0.0>, <https://github.com/hfg-gmuend/openmoji#attribution-requirements>
- G20 – Wikisłownik, „dzwon”: <https://pl.wiktionary.org/wiki/dzwon>

TTS i licencje głosów:

- G20, stos – Piper: <https://github.com/rhasspy/piper>, <https://github.com/OHF-Voice/piper1-gpl>, <https://pypi.org/project/piper-tts/>, <https://github.com/OHF-Voice/piper1-gpl/blob/main/CHANGELOG.md>
- Stos, decyzja 3 – <https://huggingface.co/rhasspy/piper-voices/blob/main/pl/pl_PL/gosia/medium/MODEL_CARD>, <https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md>, <https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html>, <https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md>, <https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md>, <https://www.openslr.org/109/>

Biblioteki i narzędzia:

- Stos, dnd-kit: <https://dndkit.com/react/quickstart>, <https://dndkit.com/extend/sensors/pointer-sensor>, <https://registry.npmjs.org/@dnd-kit/core>
- Stos, IndexedDB: <https://github.com/jakearchibald/idb-keyval/blob/main/custom-stores.md>
- Stos, Howler: <https://registry.npmjs.org/howler>, <https://github.com/goldfire/howler.js>, <https://github.com/goldfire/howler.js/issues/1767>
- Stos, TypeScript: <https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/>, <https://registry.npmjs.org/typescript-eslint/8.75.0>
- Stos, Andika: <https://software.sil.org/andika/>
- G21 – prekeszowanie: <https://vite-pwa-org.netlify.app/guide/static-assets.html>, <https://developer.chrome.com/docs/workbox/modules/workbox-build>, <https://github.com/vite-pwa/vite-plugin-pwa/blob/main/src/types.ts>
- G26 – <https://github.com/GoogleChrome/lighthouse/releases/tag/v12.0.0>, <https://playwright.dev/docs/service-workers>
- Wersje – Vite `build.target`: <https://vite.dev/config/build-options>

Hosting i dane:

- G17 – <https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages>, <https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site>, <https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages>, <https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria>, <https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts>, <https://developers.cloudflare.com/pages/>
- G22, M1, dane na iPadzie – <https://bugs.webkit.org/show_bug.cgi?id=181849>, <https://firt.dev/notes/pwa-ios/>, <https://webkit.org/tracking-prevention/>, <https://webkit.org/blog/14403/updates-to-storage-policy/>, <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing>
- Dane na Androidzie – <https://web.dev/articles/webapks>
- G16, Wake Lock – <https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes>, <https://bugs.webkit.org/show_bug.cgi?id=235687>, <https://bugs.webkit.org/show_bug.cgi?id=254545>, <https://developer.mozilla.org/en-US/docs/Web/API/Blob/type>, <https://developer.mozilla.org/en-US/docs/Web/API/AudioBuffer/getChannelData>

iPad i Android:

- G18, orientacja – <https://github.com/mdn/browser-compat-data/blob/main/api/ScreenOrientation.json>, <https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/ScreenOrientation.idl>, <https://android-developers.googleblog.com/2025/01/orientation-and-resizability-changes-in-android-16.html>, <https://support.apple.com/en-us/111795>, <https://support.apple.com/en-us/102499>, <https://support.google.com/android/answer/9455138>
- Róg ekranu, pełny ekran, aktywacja – <https://support.apple.com/en-us/125309>, <https://bugs.webkit.org/show_bug.cgi?id=301994>, <https://bugs.webkit.org/show_bug.cgi?id=272392>, <https://bugs.webkit.org/show_bug.cgi?id=280181>, <https://github.com/mdn/browser-compat-data/blob/main/api/Element.json>, <https://bugs.webkit.org/show_bug.cgi?id=264218>, <https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes>, <https://html.spec.whatwg.org/multipage/interaction.html#activation-triggering-input-event>
- G21 – <https://bugs.webkit.org/show_bug.cgi?id=237322>, <https://developer.mozilla.org/en-US/docs/Web/API/Audio_Session_API>, <https://developer.apple.com/library/safari/documentation/audiovideo/conceptual/using_html5_audio_video/Device-SpecificConsiderations/Device-SpecificConsiderations.html>, <https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes>
- G23 – <https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService>, <https://readium.org/speech/docs/WebSpeech.html>
- G25 – <https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state>, <https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay>, <https://bugs.webkit.org/show_bug.cgi?id=281566>, <https://bugs.webkit.org/show_bug.cgi?id=263627>, <https://bugs.webkit.org/show_bug.cgi?id=291892>
- Mikrofon – <https://bugs.webkit.org/show_bug.cgi?id=236219>, <https://bugs.webkit.org/show_bug.cgi?id=327237>, <https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/UserMediaPermissionRequestManagerProxy.cpp>
- Wersje iPadOS – <https://support.apple.com/en-us/100100>, <https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes>, <https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes>, <https://developer.apple.com/documentation/safari-release-notes/safari-27_2-release-notes>
- M2 – <https://developer.apple.com/library/archive/releasenotes/General/WhatsNewInSafari/Articles/Safari_10_0.html>
- M3 – <https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackSettings/noiseSuppression>

## Co dodano po MVP

Plan: `docs/superpowers/plans/2026-12-23-po-mvp.md` (SPEC §11, „Po MVP”).

- **Raport tygodniowy** to pierwszy widok zakładki „Postęp”, gdy była już jakaś sesja. Obejmuje tydzień od poniedziałku do niedzieli i daje się cofać do tygodnia pierwszej sesji. Mówi o dniach z sesją, dobrych odpowiedziach za pierwszym razem (obok liczby z poprzedniego tygodnia), nowym i opanowanym materiale, parach mylonych co najmniej dwa razy i o tym, co było najtrudniejsze. Bieżący tydzień mówi też, co będzie dalej i na utrwalenie czego program czeka.
- **Raport nie ocenia dziecka i niczego nie wysyła.** Nie ma w nim serii dni ani celów (SPEC §1: bez presji). Kończy się jedną propozycją zabawy bez tabletu, o tym, co się myli. Jest wyliczany z dziennika, więc działa też dla sesji sprzed tej wersji.

### Poziomy 6 i 7

Kroki, słowa i uzasadnienie: `docs/superpowers/plans/2026-12-23-poziomy-6-7.md`.

- **18 kroków, 16 liter, 54 sylaby i 180 słów** do Ł Ó Ż Ę Ą, dwuznaków oraz Ś Ć Ń Ź z miękkim „i”. SPEC §6 wymienia tylko litery. Poziom 6 zaczyna krok bez nowej litery (STO, KRO, PLA, DRA), bo większość późniejszych słów ma dwie spółgłoski obok siebie. Dwuznaki i litery z kreską przeplatają się: podobne znaki (Ś i SZ, Ć i CZ) nigdy nie są na jednym podpoziomie.
- **Ćwiczone są tylko sylaby, które rodzic nagrywa (2–4 na krok).** Pozostałe sylaby słów dziecko widzi wyłącznie w słowach. Do nagrania dochodzi 13 głosek i 48 sylab, w dwóch osobnych, zwiniętych częściach zakładki „Nagrania”. Ó, CH i RZ nie mają własnych nagrań, bo brzmią jak U, H i Ż.
- **W ostatnim pudełku przerwa rośnie** (inaczej niż w SPEC §5.3: „5 → 14 dni”): 14, 28, 56 i dalej 60 dni, dopóki odpowiedzi są dobre; po pomyłce znów od 14. Ze stałą przerwą powtórki ponad stu opanowanych elementów zajmowały prawie całą sesję i dziecko przez 160 dni poznawało 3–11 z nowych słów.
- **Nowy krok czeka też na słowa:** dopóki dziecko nie przeczyta czterech słów z poprzednią nowością (albo wszystkich, gdy jest ich mniej). Dotyczy całego programu. Raport tygodniowy mówi o tym w „Co dalej”.
- **Sesja zaczyna od jednego nowego słowa** programu (a przed nim od słowa rodzica, jeśli jakieś czeka), a powtórki bierze na zmianę z trzech źródeł: w nauce, potrzebne do następnego kroku, opanowane. Nowe słowo czeka, gdy zaległych powtórek (pudełka 0–2) jest więcej niż zadań do końca sesji: w krótkich sesjach, przy 75–80% dobrych odpowiedzi, niektóre słowa wracały dopiero po kilku tygodniach.
- **Po aktualizacji dziecko nadrabia też stare słowa.** Poprzednia wersja wprowadzała je wolno, więc po dwóch miesiącach czekało ich ok. 30. Gdy następny krok nie czeka na nowe słowa, pierwsze są te, które czekają najdłużej.
- **„Przeczytaj i pokaż” (E7) czeka na pasujący obrazek tylko z tej samej krainy mapy.** Inaczej DOM, DOMY, JAJO, CEBULA, FOKA i ANANASY straciłyby to zadanie aż do poziomu 6 lub 7, bo dopiero tam są słowa na tę samą literę (G13).
- **Dobry kafelek w „Ułóż słowo” najpierw daje krótki dźwięk, potem swoją sylabę.** Samo „nie” z NIEDŹWIEDŹ brzmiałoby jak odmowa.
- **Sylaby i słowa mają nowe pliki audio.** Głos urywał ostatnią samogłoskę, gdy tekst nie kończył się kropką. Nagrania rodzica zostają i nadal mają pierwszeństwo.
- **Bramka (G31) nie słabnie po poziomach 6–7:** pyta o iloczyn zapisany słowami („trzy razy siedem”), a samo przeczytanie liczebników do odpowiedzi nie wystarcza.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy dziecko rozumie nowe polecenia („Te dwie literki razem to…”, „To też jest…”) i czy ok. 5 dni na krok to dobre tempo.

### Małe litery

Kolejność, tempo i uzasadnienie: `docs/superpowers/plans/2026-12-23-male-litery.md`. Zastępuje decyzję 4 („tylko wielkie litery”).

- **Każdy mały kształt liter z poziomów 1–5 to osobny element (G12)** z własnym pudełkiem, bramką i powtórkami, bo opanowane B nie znaczy, że dziecko rozpoznaje b. Głoska jest ta sama, więc rodzic nic nie nagrywa.
- **Osiem kroków po trzy litery między poziomem 5 a 6.** Najpierw kształty takie same jak wielkie (o, k, s, w, y, p). W symulacji trwa to ok. trzech tygodni, a w krótkich sesjach ok. miesiąca, i o tyle później zaczyna się poziom 6. Dziecko, które jest już dalej, dostaje je jako najbliższe kroki.
- **Ł, SZ i pozostałe znaki z poziomów 6–7 nie mają osobnego małego elementu.** „ł” to mała „l” z kreską znaną z Ł, a „sz” to „s” i „z”. Karta „Poznaj literkę” pokazuje od razu „Ł ł”.
- **Zadanie jest w całości wielkimi albo w całości małymi literami.** Małymi dopiero, gdy dziecko zna wszystkie małe litery napisu, więc słowa przechodzą na nie po kolei, a nie w jeden dzień. Wielkie litery wracają w swoich powtórkach.
- **Podobne małe litery nie stoją obok siebie, dopóki dziecko nie opanuje obu** (a i o, n i u, l i ł). Dotyczy to sylab („ma” i „mo”) i kafelków jednego słowa: JAJO układa się do tego czasu z wielkich liter.
- **Ustawienie rodzica (Z5)** ma trzy możliwości: „Najpierw wielkie, potem małe” (domyślna), „Najpierw wielkie, potem na zmianę” i „Tylko wielkie”. SPEC proponuje samo „małe” i „obie” od pierwszego dnia; tu program zawsze zaczyna od wielkich, bo b, d i p mylą się dużo częściej niż B, D i P. Przerwana sesja nie wraca, jeśli rodzic w międzyczasie włączył albo wyłączył małe litery, które dziecko już zna: ▶ zaczyna wtedy nową.
- **Małe litery mają ten sam rozmiar pisma co wielkie**, choć „o” wychodzi przez to niższe niż 120 px ze SPEC §9: po wysokości dziecko odróżnia „o” od „O”. Napis stoi na kafelku trochę wyżej, żeby zmieścić „g”, „j”, „p” i „y”.
- **Mała litera dochodzi do naklejki swojej wielkiej** („A a”), a nie jako osobna: album się nie wydłuża. Gdy rodzic zaznaczy jako znaną tylko małą, nagroda za nią przychodzi razem z wielką.
- **Kopia zapasowa z małymi literami ma wersję formatu 2, a ze zdaniami 3.** Tablet ze starszą aplikacją powie „nowsza wersja”, zamiast wczytać plik i zatrzymywać się przy każdym ▶.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy „To jest mała literka” jest zrozumiałe bez dodatkowego wyjaśnienia i czy zacząć małe litery dopiero po poziomie 5, a nie po poziomie 7.

### Zdania

Dobór zdań i uzasadnienie: `docs/superpowers/plans/2026-12-23-zdania.md`.

- **Zdania (SPEC §6, poziom 8) przychodzą wcześniej, niż mówi SPEC:** nie po poziomie 7, lecz od poziomu 3, każde osobno, gdy dziecko poznało wszystkie jego litery i **opanowało** słowa z obrazków. Pierwsze jest zwykle w drugim miesiącu („MAMA MA LODY.”). Po ostatnim poziomie dziecko czekałoby na nie ponad pół roku.
- **Nowe zadanie E8:** zdanie na karcie i trzy obrazki (na początku dwa), każdy z dwóch części: kto i co. Złe obrazki zmieniają jedną z nich albo obie, więc trzeba przeczytać całość. Żarówka czyta zdanie słowo po słowie, a po dobrej odpowiedzi słychać je w całości.
- **Najwyżej jedno zdanie w sesji**, także po pomyłce. Zdanie z pomyłką wraca pierwsze następnym razem, a przeczytane z żarówką – raz, następnego dnia; potem idą nowe. W symulacji program zwalnia przez zdania o kilka dni na cztery miesiące.
- **Przy zdaniu polecenie powtarza się po 20 s, a nie po 8 (SPEC §4).** Początkujące dziecko składa całe zdanie kilkanaście sekund i głos przerywałby mu czytanie. Poprawny obrazek podświetla się po około minucie.
- **126 zdań, 2–4 słowa.** Nie ma w nich słów z jednej litery („w”, „z”, „i”), bo pojedynczej głoski nie wolno wziąć z syntezatora, ani form, w których Polacy się różnią („je banan” i „je banana”). Końcowe „ę” czyta głos jak „e”, tak jak się mówi („rybe”, „kawe”).
- **Rodzic nic nowego nie nagrywa.** Zdania i formy słów (RYBĘ, JEST) czyta ten sam głos co polecenia, a MA, JE, NA i TO brzmią jak sylaby, które dziecko zna, także z nagrania rodzica.
- **W panelu rodzica** zdania są w raporcie tygodniowym. Osobnej listy w „Postępie” nie mają, tak jak słowa.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy dziecko rozumie obrazek złożony z dwóch części, czy głos czyta zdania wyraźnie i czy jedno zdanie dziennie to dobra ilość.

### Pisanie liter palcem

Kolejność kresek, wygląd i uzasadnienie: `docs/superpowers/plans/2026-12-23-pisanie-palcem.md`.

- **Nowe zadanie E9:** na literze leży kłębek włóczki, dziecko prowadzi go palcem po kreskach, a za nim zostaje nitka. Najpierw drogę pokazuje łapka kotka, a gdy dziecko się zatrzyma albo próbuje w złą stronę, po 8 s pokazuje resztę. SPEC wymienia tylko „rysowanie liter palcem”, bez szczegółów.
- **Bez ocen i bez błędów.** Wolno oderwać palec i zjechać z litery: kłębek czeka. Zadanie nie zmienia pudełek ani raportu tygodniowego.
- **Zaraz po „Poznaj literkę”** każdej nowej litery (małych przychodzi jednego dnia do trzech, w krótkiej sesji do dwóch), a w sesji bez nowej litery raz, z literą, którą dziecko ostatnio myliło albo się jej uczy.
- **Dochodzi do zadań sesji:** z czytaniem jest ich tyle samo co przedtem (20 albo 12), więc program nie zwalnia, a sesja trwa ok. pół minuty dłużej. Kropek u góry jest wtedy o jedną więcej, a w dniu małych liter o dwie albo trzy. Limit czasu sesji (SPEC §5.1) się nie zmienia.
- **Wszystkie pojedyncze litery, wielkie i małe (64 kształty).** Dwuznaki nie: SZ to dwie litery, które dziecko już pisało.
- **Litery drukowane, takie jak w zadaniach z czytaniem.** Pisanych dziecko nauczy się w szkole, a tu ruch ręki ma tylko pomóc zapamiętać kształt. Kto woli zostawić pisanie szkole, wyłącza je w „Ustawieniach” („Pisanie liter palcem”).
- **Kopia zapasowa ma wersję formatu 4**, bo przerwana sesja może czekać na zadaniu, którego starsza aplikacja nie zna.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy palec dziecka nie zsuwa się z kłębka, czy kolejność kresek zgadza się z tym, co dziecko zna z przedszkola, i czy pisanie ma być włączone od początku.

### Słowa osobiste

Reguły i uzasadnienie: `docs/superpowers/plans/2026-12-23-slowa-osobiste.md`.

- **Zakładka „Słowa”** zamiast pola `personalWords` w ustawieniach (SPEC §6). Rodzic wpisuje słowo, poprawia podział na kafelki, daje zdjęcie albo rysunek z aplikacji i nagrywa: słowo i te jego sylaby, których nie ma w programie. Przy każdym słowie panel mówi, na jakie litery czeka, a gdy słowo jest z wyższego poziomu niż dziecko, także od którego poziomu będzie dostępne i na którym jest dziecko (G30).
- **Dziecko układa słowo z kafelków dopiero, gdy opanuje wszystkie jego litery (SPEC §6)**, a pisownię zna co najmniej od wczoraj (13.4). Wcześniej słyszy je w zadaniu o pierwszej literze („To jest Zosia. Na jaką literkę…?”), gdy tylko zna tę literę. Tam nie ma napisu, więc reguły grafemów nie są naruszone (G3). Wyjątek to słowa, które zaczynają się miękko (Piotr, Nina) albo od Y (Yeti): na początku słychać w nich inną głoskę, niż mówi litera.
- **Każde takie imię dziecko słyszy w jednej z najbliższych sesji po dodaniu, a potem co dwa tygodnie**, zwykle jedno w sesji. Los nie wystarczał: znana litera wraca głównie w rozgrzewce, w której nie ma słów, więc w symulacji imię dodane kilka dni po swojej literze zwykle nie padało przez następny miesiąc. Co tydzień dziesięć imion spowalniałoby krótkie sesje dwa razy bardziej.
- **Program nigdy nie czeka na słowo rodzica.** Nowe słowo rodzica idzie przed nowymi słowami programu, ponad ich limit, a drugie w tej samej sesji tylko wtedy, gdy nie czeka żadne słowo programu. W krótkiej sesji z wieloma powtórkami słowo programu może przez nie poczekać do następnego dnia. W symulacji (dwa miesiące) trzy imiona nie zmieniają tempa programu, a osiemnaście słów dopisanych naraz opóźnia nowe kroki średnio o dzień lub dwa; w krótkich sesjach dziecka z poziomu 6 o ok. 5 dni. Tych słów nie ma na mapie ani w albumie; są w raporcie tygodniowym.
- **„Przeczytaj i pokaż” (E7) porównuje zdjęcia tylko ze zdjęciami**, od trzech dostępnych słów z różnymi zdjęciami. Wśród rysunków zdjęcie samo zdradzałoby odpowiedź.
- **Imię pisze się od wielkiej litery** także wtedy, gdy reszta zadania jest małymi („Zosia”, kafelek „Zo”).
- **Zdjęcie jest zmniejszane do 512 px i zapisywane od nowa**, więc bez miejsca i daty, które dopisuje aparat. Słowa, zdjęcia i nagrania są tylko na tablecie i w kopii zapasowej. Reset postępu ich nie usuwa, a wczytanie kopii je dołącza.
- **Pierwsza zmiana budowy bazy (wersja 2) i format kopii 5.** Aktualizacja z poprzedniej wersji zachowuje postęp, nagrania i przerwaną sesję (sprawdzone w obu przeglądarkach). Kopii z tej wersji starsza aplikacja nie wczyta.
- **Rozmiar kafelków i słów liczy się z szerokości liter, a nie z ich liczby**, bo rodzic może wpisać dowolne słowo do 12 liter (WMAWMA jest o ponad połowę szersze niż ILITIL).
- **Czego nie da się dopisać:** słów z Q, V, X, dwóch wyrazów naraz i słów, których uczy program, poza MIKOŁAJ i RÓŻA, bo to też imiona. Słowa, które czyta się inaczej, niż się pisze (Charlie), aplikacja przyjmie, ale uczyłaby ich źle, dlatego formularz przed nimi ostrzega.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy podział imienia na kafelki zgadza się z tym, jak je wymawiacie, i czy dziecko poznaje zdjęcia w małym rozmiarze.

### Sesje bez limitu dziennego

Decyzje i pomiary: `docs/superpowers/plans/2026-12-25-sesje-bez-limitu.md`. Życzenie właściciela z 2026-12-25; zastępuje jedną sesję dziennie z SPEC §3.1.

- **Po skończonej sesji ▶ zaczyna następną**, ile razy dziecko chce, także po aktualizacji aplikacji, która już jest na tablecie. Kto woli jak dotąd, wybiera „Ustawienia” → „Sesje w ciągu dnia” → „Jedna dziennie”: ▶ po sesji otwiera wtedy album, a jedną dodatkową, z samymi powtórkami, odblokowuje rodzic.
- **Nic nie zachęca do następnej.** Każda sesja kończy się sama, po nagrodzie jest ekran startowy, a głos mówi „Do zobaczenia!” (nowa fraza) zamiast „Do jutra!”.
- **Nowy krok programu nadal przychodzi najwyżej raz dziennie**, niekoniecznie w pierwszej sesji. Pierwsze trzy litery mogą przyjść jednego dnia, bo z samym A nie ma czego ćwiczyć, a zaczęta rodzina sylab idzie dalej w następnej sesji. Słaby początek (G6) zatrzymuje nowy materiał w swojej sesji, a nie do końca dnia.
- **Pudełko (G5) zmienia tylko pierwsza sesja dnia, która pytała o element.** Następne już go tylko ćwiczą: nie podnoszą pudełka i nie obniżają, a pomyłka skraca w nich najwyżej długą przerwę ostatniego pudełka, znów do 14 dni. Gdyby pomyłka po południu kasowała awans z rana, dziecko umiałoby tym mniej, im więcej by grało. W symulacji przy 60% dobrych odpowiedzi opanowywało w 60 dni 3,5 litery przy jednej sesji dziennie, a tylko 1,3 przy trzech; teraz przy trzech 5,3. Pomyłki ze wszystkich sesji nadal widzi bramka następnego kroku i raport.
- **Następna sesja nie zaczyna się tym, co przed chwilą nie wyszło**, chyba że dziecko nie zna jeszcze nic innego. Element, który odpadł po drugim błędzie (G15), może wrócić tego samego dnia, ale w jej środku; na końcu tylko wtedy, gdy nic innego nie mieści się już w limitach powtórzeń.
- **Program idzie szybciej**, bo dziecko prędzej czyta słowa, na które czeka następny krok, i utrwala litery. W symulacji (85% dobrych odpowiedzi, sesje normalne) małe litery zaczynają się po ok. 108 dniach przy jednej sesji dziennie, po 58 przy dwóch i po 42 przy trzech; poziom 6 po 129, 68 i 50.
- **„Nowe” znaczy teraz „z tej sesji”, a nie „z tego dnia”.** Bez tego druga sesja dnia miałaby dwa zadania, a czwarta żadnego: litera z rana czekałaby do jutra. Słowa i zdania nadal czekają jeden dzień po ostatniej nowej części pisowni.
- **Naklejka jest za każdą skończoną sesję.** Różnych jest 216, więc przy trzech sesjach dziennie zaczną się powtarzać po ok. dziesięciu tygodniach.
- **Album ma własny przycisk**: książeczka z ostatnią naklejką na okładce, w lewym dolnym rogu ekranu startowego, od pierwszej skończonej sesji. Po lewej, tak jak 🔊 w zadaniach, bo z prawej strony opiera się dłoń, która naciska ▶.
- **Szybkie stukanie po nagrodzie nie zaczyna sesji.** Po nagrodzie i po albumie ekran startowy pomija dotknięcia, które zaczęły się w ciągu 0,4 s, a każde z nich liczy ten czas od nowa, najwyżej do 1,5 s.
- **Do sprawdzenia przez właściciela** (działa wariant domyślny): czy dziecko samo odkłada tablet i czy jedna nowa litera dziennie nie jest za szybka przy kilku sesjach.
