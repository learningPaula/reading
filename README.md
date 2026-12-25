# Czytam z Kotkiem

Aplikacja PWA do codziennej, krótkiej nauki czytania po polsku dla 5-latka. Działa na tablecie
jak zwykła aplikacja (iPad: Safari → ekran początkowy, Android: Chrome → „Zainstaluj aplikację”),
także bez internetu. Dziecko nie musi nic czytać – polecenia są dźwiękowe, a wszystkie dane
zostają na tablecie.

Specyfikacja: [SPEC.md](SPEC.md), uzasadnienie: [ANALIZA.md](ANALIZA.md), zasady pracy nad kodem:
[CLAUDE.md](CLAUDE.md).

Stan: MVP (SPEC §11, etapy 1–8) jest gotowe i działa pod stałym adresem; zostaje
[odbiór na tablecie z dzieckiem](#odbiór-test-na-tablecie-z-dzieckiem). Gotowa jest też cała lista
„Po MVP”: raport tygodniowy dla rodzica, poziomy 6 i 7 (polskie znaki, dwuznaki, miękkie „i”), małe
litery, zdania, pisanie liter palcem i własne słowa rodziny, np. imię dziecka
([plan](docs/superpowers/plans/2026-12-23-po-mvp.md)).

Co jest w aplikacji:

- krótka sesja: powitanie, mapa przygody, zadania dziesięciu typów (E0–E9), podpowiedzi i naklejka;
  ile razy dziennie dziecko chce (rodzic może ustawić jedną dziennie), a przerwana wraca tego samego
  dnia;
- program od samogłosek do słów w rodzaju NIEDŹWIEDŹ (51 kroków, 39 liter i dwuznaków, 252 słowa,
  126 krótkich zdań), z powtórkami Leitnera; najpierw wielkimi literami, po poziomie 5 także małymi;
- panel rodzica: postęp i raport tygodniowy, nagrania głosek i sylab, własne słowa ze zdjęciem,
  ustawienia, kopia zapasowa;
- praca bez internetu, bez kont, reklam i zbierania danych.

## Wymagania

- Node.js 24 (wersja zapisana w `.nvmrc`) i npm.

## Uruchomienie lokalne

```bash
npm ci
npm run dev
```

`npm run dev` uruchamia serwer deweloperski Vite (`http://localhost:5173`). Serwer nasłuchuje też
w sieci lokalnej, ale adres w rodzaju `http://192.168…` nie jest bezpiecznym kontekstem (secure
context): przeglądarka nie udostępni tam service workera, mikrofonu ani trwałej pamięci. Zachowanie
PWA (instalacja, offline, trwała pamięć) oceniaj więc tylko przez HTTPS albo `localhost` – patrz
[Test na prawdziwym tablecie przed wdrożeniem](#test-na-prawdziwym-tablecie-przed-wdrożeniem).
W trybie deweloperskim service worker jest zresztą wyłączony; PWA działa w buildzie produkcyjnym:
`npm run build && npm run preview` (`http://localhost:4173`).

## Testy

```bash
npm test                                 # testy jednostkowe (Vitest)
npx playwright install chromium webkit   # jednorazowo: przeglądarki dla Playwright
npm run test:e2e                         # testy e2e (Playwright)
```

`npm run test:e2e` sam buduje aplikację ze ścieżką bazową `/czytanie/` (`BASE_PATH=/czytanie/`)
i serwuje ją przez `vite preview` na porcie 4373 (innym niż domyślne porty `npm run dev`
i `npm run preview`). Testy działają w dwóch projektach: `android-tablet` (Chromium, Galaxy Tab S4
poziomo) i `ipad` (WebKit, iPad Pro 11 poziomo). Pierwsze uruchomienie, pracę bez serwera
i aktualizację (`e2e/update.spec.ts`) sprawdzają oba. Tryb samolotowy przeglądarki, dotyk
(długie naciśnięcie, dłoń na ekranie) i warunki instalacji działają tylko w Chromium.

Na macOS ekran musi być włączony: gdy zgaśnie, WebKit przestaje rysować klatki i testy `ipad`
kończą się przekroczeniem czasu. Pomaga `caffeinate -dimsu npm run test:e2e`.

## Symulacja 30 dni

Symulacja sprawdza tempo programu (decyzja 5 i G6 w
[docs/UWAGI-DO-SPECYFIKACJI.md](docs/UWAGI-DO-SPECYFIKACJI.md)) na prawdziwym programie nauki
i silniku: symulowane dziecko przez 30 dni robi jedną sesję dziennie i odpowiada poprawnie
z prawdopodobieństwem 85% albo 60%, w sesjach normalnych i krótkich, po 100 przebiegów (ziarna
1–100, więc wynik jest zawsze ten sam). Piąty wiersz to 60% w sesjach normalnych z progiem
odblokowania obniżonym do 60%: w nim nowy materiał zatrzymuje dopiero reguła słabego dnia.
Działa w ramach `npm test`; tabele pokazuje:

```bash
npm run simulate
```

Dla każdego wiersza (np. `p=0.85 normal`) test wypisuje przebieg z ziarnem 1, dzień po dniu:

| Kolumna | Znaczenie |
|---|---|
| `tasks` | zadania w sesji |
| `right/graded`, `accuracy` | odpowiedzi poprawne za pierwszym razem i bez podpowiedzi / wszystkie ocenione (bez E0) |
| `step started` | krok programu rozpoczęty tego dnia (najwyżej jeden) |
| `continued` | krok, którego rodzina sylab była kontynuowana |
| `checkpoint` | decyzja o nowym materiale: `newStep`, `continueStep` albo powód odmowy – `gate` (warunek odblokowania), `words` (dziecko nie przeczytało jeszcze czterech słów z poprzednim krokiem), `brake` (więcej niż 2 elementy w pudełku 0), `weakDay` (co najmniej 5 odpowiedzi i mniej niż 60% poprawnych), `alreadyToday`, `noRoom`, `missingAudio`, `adventureComplete`; `no checkpoint` – sesja skończyła się wcześniej |
| `introduced` | elementy wprowadzone w sesji (litery, sylaby, słowa, głoski E0); po odmowie `weakDay` albo `brake` także żadne nowe słowo |

Pod tabelą jest podsumowanie wszystkich 100 przebiegów: w ilu dziecko poznało samogłoski oraz M i L
(ich kroki się zaczęły), mediana dnia startu L, mediana liczby rozpoczętych kroków i liczba naruszeń.

Test nie przechodzi, gdy przy 85% poprawnych odpowiedzi samogłoski oraz M i L poznało mniej niż 95
ze 100 symulowanych dzieci, gdy w piątym wierszu reguła słabego dnia ani razu nie odmówiła albo gdy
którykolwiek przebieg narusza regułę: napis z niepoznanym grafemem (13.4), więcej niż jeden nowy
krok dziennie, nowy materiał przed spełnieniem warunku odblokowania, mimo hamulca albo po słabym
początku sesji (G6), pudełko Leitnera rosnące więcej niż raz dziennie albo dla elementu, który na
początku sesji nie był do powtórki (G5), sesja bez żadnego zadania, za dużo lub za gęsto powtórzeń
jednego elementu w sesji
(G15), poprawna odpowiedź w tym samym miejscu więcej niż 2 razy z rzędu (G13), dwa obrazki
pasujące do jednego słowa w E7 (G14). Komunikat błędu
podaje pierwsze naruszenia z numerem ziarna i dnia. Liczby programu (próg 80%, okno 5 prób,
hamulec…) są w `DEFAULT_ENGINE_PARAMS` (`src/engine/params.ts`).

Poziomy 6 i 7 sprawdza osobny test (`tests/simulation/later.test.ts`): dziecko, które opanowało
poziomy 1–5, przez 100 dni odpowiada poprawnie w 90%. Każdy z 18 kroków musi się w tym czasie zacząć,
a dziecko musi poznać co najmniej 4 słowa z nowością w ciągu 10 dni. Małe litery sprawdza
`tests/simulation/smallLetters.test.ts`: wszystkie osiem kroków zaczyna się w ciągu 21 dni (w krótkich
sesjach: 30). Zdań pilnuje `tests/simulation/sentences.test.ts`: pierwsze przychodzi w drugim miesiącu,
a liter dziecko uczy się przez nie najwyżej o dwa kroki wolniej w ciągu 60 dni.

Wszystkie te symulacje mają jedną sesję dziennie. Kilka sprawdza `tests/simulation/manySessions.test.ts`
(opcja `perDay`): trzy dziennie przez miesiąc i osiem dziennie od pierwszego dnia. Nowy krok przychodzi
wtedy nadal najwyżej raz dziennie, a pudełko elementu zmienia tylko pierwsza sesja dnia, która o niego
pytała; pozostałych reguł pilnuje każda sesja osobno. Przy 85% poprawnych odpowiedzi żadna sesja nie jest
krótsza od pierwszej, a program idzie szybciej niż przy jednej dziennie; przy 60% dziecko opanowuje co
najmniej tyle samo liter.

## Generowanie dźwięków

Polecenia, sylaby, słowa i zdania (SPEC §7.3) są wygenerowane wcześniej i leżą w repozytorium
(`public/audio/`, lista w `src/audio/bundled-audio.json`); aplikacja nigdy nie używa syntezatora.
Głosek syntezator nie czyta: nagrywa je rodzic w panelu. Po zmianie fraz
(`src/content/phrases.ts`) albo programu (`src/content/curriculum.ts`) wygeneruj brakujące pliki
(potrzebne: Python 3, `ffmpeg` z libmp3lame):

```bash
python3 -m venv .piper.local/venv
.piper.local/venv/bin/pip install piper-tts==1.9.0
.piper.local/venv/bin/python -m piper_tts.download_voices pl_PL-gosia-medium --download-dir .piper.local/voices
npm run audio                # tylko nowe i zmienione
npm run audio -- --dry-run   # tylko liczby, bez generowania
npm run audio -- --force     # wszystkie od nowa
```

Sylaby, słowa i zdania głos czyta bez losowości: ten sam tekst daje zawsze ten sam plik, wyraźniejszy
niż z domyślną, „żywą” intonacją, która zostaje w poleceniach. Zdania czyta o 20% wolniej, bo inaczej
słowa się zlewają; gdy to nie wystarcza, zmień zdanie („panda je lody” brzmiało jak „pan daje lody”,
więc jest „panda lubi lody”). Tekst sylaby
i słowa kończy się kropką albo wykrzyknikiem, bo bez znaku głos urywa ostatnią samogłoskę w połowie.
Test porównuje fonemy każdego pliku z zasadami polskiej wymowy (`scripts/audio/pronounce.ts`).

Potem otwórz w przeglądarce `audio-review.local/index.html` i odsłuchaj nowe pliki (G20). Źle
wymówiony plik popraw w `scripts/audio/overrides.ts` (inna pisownia albo fonemy w `[[ ]]`)
i uruchom `npm run audio` ponownie. Katalogi `*.local` nie trafiają do repozytorium.
Atrybucje głosu: [CREDITS.md](CREDITS.md).

## Pełne sprawdzenie

```bash
npm run check
```

Kolejno: lint (ESLint + Prettier), typy (`tsc`), testy jednostkowe, build i budżet rozmiaru
(cała paczka w `dist/` bez plików audio ≤ 500 KB po kompresji gzip,
`scripts/check-bundle-size.mjs`). CI w GitHub Actions uruchamia te same kroki oraz testy e2e.

## Wdrożenie na GitHub Pages

Zrobione: każdy push do `main` wydaje nową wersję (krok 4). Kroki 1–3 są tylko na wypadek
zakładania strony od nowa, na tym samym koncie i z tą samą nazwą repozytorium.

1. Utwórz repozytorium na GitHubie. W planie GitHub Free strony Pages działają tylko z
   repozytoriów publicznych, więc **nigdy nie commituj danych osobowych** (imienia dziecka,
   nagrań, zdjęć).
2. W repozytorium: **Settings → Pages → Source: GitHub Actions**.
3. Wypchnij gałąź `main`.
4. Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) przy każdym pushu do
   `main` uruchamia testy, buduje aplikację i ją wdraża (pull requesty są tylko testowane).
   Adres aplikacji: `https://<użytkownik>.github.io/<repozytorium>/`.
   Jeśli pierwsze wdrożenie się nie powiodło (Pages nie było jeszcze włączone), uruchom je
   ponownie: **Actions → „CI & GitHub Pages” → Run workflow**.

Ścieżkę bazową (`/<repozytorium>`) workflow pobiera z `actions/configure-pages` i przekazuje do
buildu jako `BASE_PATH`.

**Adres aplikacji jest wybrany i ma się nie zmieniać** (2026-12-22: strona projektu na koncie,
na którym jest to repozytorium). Postęp i nagrania należą do adresu: pod nowym adresem aplikacja
startuje pusta, a stara przestaje dostawać aktualizacje. Dlatego:

- nie zmieniaj nazwy konta ani repozytorium, nie usuwaj repozytorium, nie przenoś go na inne konto
  ani do organizacji, nie rób z niego prywatnego i nie ustawiaj własnej domeny, ani tutaj, ani na
  stronie użytkownika (`<użytkownik>.github.io`);
- nie publikuj na tym koncie drugiej kopii aplikacji, choćby testowej: na Androidzie miałaby tę
  samą bazę i mogłaby zmienić albo skasować postęp dziecka;
- inne strony tego konta mają na tablecie wspólną pamięć z aplikacją, więc wolno im kasować tylko
  własne dane. Zasada do wklejenia przy tworzeniu nowej strony:
  [docs/HOSTING.md, rozdział 2](docs/HOSTING.md#zasady-dla-wspólnego-adresu).

## Instalacja na tablecie

Te same wskazówki pokazuje panel rodzica (przytrzymaj kłódkę w prawym górnym rogu
przez 3 sekundy, dotknij wyniku mnożenia i wybierz „O aplikacji”):

- iPad: najpierw zaktualizuj system, co najmniej do iPadOS 26.7.3 albo 27.2.1. W starszych
  wersjach bywa, że po ponownym otwarciu aplikacji nie ma dźwięku albo nagrania się nie odtwarzają.
- iPad (Safari): Udostępnij → „Dodaj do ekranu początkowego”, zostaw włączone „Otwórz jako
  aplikację” → uruchom ikonę „Kotek”. Twórz tylko jedną ikonę i nie usuwaj jej: postęp i nagrania
  należą do tej ikony.
- Android (Chrome): menu ⋮ → „Zainstaluj aplikację” (nie „Dodaj skrót”). Nie czyść potem w Chrome
  plików cookie i danych witryn ani danych aplikacji Chrome w ustawieniach Androida: zniknęłyby
  postęp i nagrania.
- Cały ekran: na iPadzie z iPadOS 26 lub nowszym wybierz w ustawieniach wielozadaniowości tryb,
  w którym aplikacje zajmują cały ekran (nie aplikacje w oknach ani Stage Manager) – wtedy
  kontrolki okna nie zasłaniają lewego górnego rogu. Na Androidzie nie otwieraj aplikacji na
  podzielonym ekranie ani w wyskakującym okienku.
- Test offline: uruchom zainstalowaną aplikację z internetem i poczekaj, aż „Działanie offline”
  pokaże „gotowe” (za pierwszym razem ok. minuty). Potem zamknij ją, włącz tryb samolotowy
  i otwórz ponownie z ikony.
- Brak dźwięku? Podgłośnij tablet, sprawdź tryb cichy i dotknij ▶ na ekranie startowym.
- Napis „Obróć tablet poziomo”: ekran się nie obraca? Wyłącz blokadę orientacji w Centrum
  sterowania / szybkich ustawieniach. Tablet leży poziomo, a napis nie znika? Aplikacja jest
  w oknie lub na podzielonym ekranie – otwórz ją na całym ekranie.
- Żeby dziecko nie wyszło z aplikacji: iPad – Dostęp nadzorowany (Ustawienia → Dostępność;
  uruchom w poziomie i wyłącz „Ruch”, wtedy ekran się nie obraca); Android – blokada obrotu
  i Przypinanie aplikacji z PIN-em (Ustawienia → Bezpieczeństwo).

## Jak sprawdzić Etap 1 na tablecie

- [ ] Ikona „Kotek” jest na ekranie głównym (początkowym).
- [ ] Aplikacja otwiera się bez pasków przeglądarki: Android – na pełnym ekranie; iPad – jako
      osobna aplikacja z widocznym paskiem stanu (to oczekiwane, iPad nie pozwala go ukryć).
- [ ] Panel rodzica → „O aplikacji” → „Test dźwięku” odtwarza krótki dźwięk – także wtedy, gdy iPad
      jest w trybie cichym.
- [ ] W pionie widać nakładkę „Obróć tablet poziomo”.
- [ ] iPad z iPadOS 26+: w trybie wielozadaniowości, w którym aplikacje zajmują cały ekran,
      aplikacja wypełnia ekran, w lewym górnym rogu nie ma kontrolek okna, a w poziomie nie
      widać nakładki „Obróć tablet poziomo”.
- [ ] Szczypanie (powiększanie), długie przytrzymanie (menu), zaznaczanie tekstu i podwójne
      stuknięcie (powiększanie) nic nie robią.
- [ ] W karcie Chrome przeciągnięcie palcem w dół od górnej krawędzi nie odświeża strony.
- [ ] Przytrzymaj kłódkę palcem 3 s i puść – bramka z pytaniem zostaje otwarta (na iPadzie sprawdź
      w zainstalowanej aplikacji i w karcie Safari).
- [ ] Dotknij ▶ (dopiero wtedy aplikacja prosi o trwałą pamięć). Potem panel rodzica → „O aplikacji”
      pokazuje „Tryb uruchomienia: aplikacja z ekranu głównego” (na Androidzie z dopiskiem „(pełny
      ekran)”), „Działanie offline: gotowe” i „Trwała pamięć: tak”.
- [ ] Zamknij aplikację, włącz tryb samolotowy i otwórz ją ponownie z ikony → działa.

## Jak sprawdzić Etap 2 na tablecie

- [ ] W zainstalowanej aplikacji panel rodzica (zakładka „O aplikacji”)
      pokazuje „Baza danych: działa (wersja 2)” (na iPadzie
      sprawdź też po ponownym uruchomieniu z ikony).

## Jak sprawdzić Etap 3 na tablecie

Nagrywaj tylko w aplikacji uruchomionej z ikony (na iPadzie w karcie Safari nagrywanie jest
zablokowane: dane karty i aplikacji są oddzielne).

- [ ] Panel rodzica → „Nagrania”: widać „Nagrano 0 z 127” i listę „Nagraj najpierw” z jedenastoma
      głoskami (K, L, M, S, D, A, U, I, O, E, Y).
- [ ] „● Nagraj” przy A: tablet pyta o mikrofon, pojawia się odliczanie 3-2-1 i „Mów teraz”;
      powiedz „aaa”. Nagranie kończy się samo, od razu je słychać, a wiersz pokazuje „nagrane”.
- [ ] „▶ Odsłuchaj” przy A odtwarza nagranie (także w trybie cichym), a „▶ Odsłuchaj” przy MA
      odtwarza wygenerowaną sylabę.
- [ ] Nagrania nie mają szumu ani ucięć; sss, fff i hhh brzmią naturalnie (bez tłumienia szumu, M3).
- [ ] Nagranie jest tak samo głośne jak „Gdzie jest…” i wygenerowane sylaby, także gdy mówisz cicho.
- [ ] Zamknij aplikację, otwórz ją z ikony: nagranie A nadal jest.
- [ ] Tryb samolotowy: „▶ Odsłuchaj” przy MA nadal działa (pliki są w pamięci offline).
- [ ] „Kopia zapasowa” → „Przygotuj kopię” → „Udostępnij lub zapisz plik”: na iPadzie otwiera się
      arkusz udostępniania (np. „Zachowaj w Plikach”), na Androidzie plik trafia do pobranych plików.
- [ ] „Wybierz plik kopii” z zapisanym plikiem pokazuje podsumowanie; po „Zastąp postęp, dołącz
      nagrania i słowa” nagrania z kopii są na liście.

## Jak sprawdzić Etap 4 na tablecie

Pierwszy punkt sprawdź, zanim cokolwiek nagrasz, czyli przed listą Etapu 3 (albo po usunięciu nagrań
przyciskiem „Usuń”). Potem nagraj w panelu rodzica co najmniej listę „Nagraj najpierw” (bez nagrań
głosek nie da się zaplanować żadnego zadania). Po skończonej sesji ▶ zaczyna następną, także tego
samego dnia.

- [ ] Bez żadnych nagrań ▶ wraca na ekran startowy z komunikatem „Brakuje nagrań…”, a kotek mówi
      „Poproś rodzica o pomoc”.
- [ ] Po nagraniu ▶ zaczyna sesję: powitanie, potem „Poznaj literkę” (A); każde dotknięcie litery
      odtwarza nagraną głoskę.
- [ ] Polecenie pada samo po wejściu w zadanie; 🔊 w lewym dolnym rogu je powtarza. Kropki postępu
      są u góry, kłódka w prawym górnym rogu, w lewym górnym rogu nie ma nic.
- [ ] Dobra odpowiedź: dźwięk sukcesu, nagranie elementu, co druga – pochwała; zadanie zmienia się
      samo (najpóźniej po ok. 2 s). Dotknięcie ekranu pomija resztę, ale dopiero gdy wybrzmi nagranie
      elementu.
- [ ] Zła odpowiedź: łagodny dźwięk, kafelek się trzęsie i szarzeje, polecenie wraca; druga zła:
      poprawny kafelek pulsuje i tylko on reaguje.
- [ ] Bez dotykania przez ok. 8 s polecenie się powtarza; po trzecim powtórzeniu poprawny kafelek
      jest podświetlony.
- [ ] Ekran nie gaśnie w trakcie sesji (Wake Lock; jeśli gaśnie, wyłącz autoblokadę w Dostępie
      nadzorowanym).
- [ ] Przejdź do ekranu początkowego i wróć: sesja czeka na ekranie z ▶; jego dotknięcie wznawia
      dźwięk i powtarza polecenie. W tle i na ekranie z ▶ aplikacja milczy i nie daje podpowiedzi.
      Czas w tle nie liczy się do limitu sesji.
- [ ] Zostaw aplikację na noc na ekranie startowym: rano ▶ zaczyna nową sesję, a po niej kalendarz
      w „Postępie” ma zielony dzisiejszy dzień.
- [ ] Zamknij aplikację w połowie sesji i otwórz ją z ikony: ▶ wraca do tego samego zadania.
- [ ] Po ostatnim zadaniu: naklejka (i „Znasz już literkę …”, jeśli litera została opanowana),
      „Do zobaczenia!”, powrót na ekran startowy, a w jego lewym dolnym rogu album z tą naklejką.
- [ ] ▶ tego samego dnia zaczyna następną sesję; zaraz po pierwszej jest w niej nowa literka U.
      Dokończ ją.
- [ ] „Ustawienia” → „Sesje w ciągu dnia” → „Jedna dziennie”: na ekranie startowym jest księżyc „Dziś już
      ćwiczyliśmy”, a ▶ mówi „Dziś już ćwiczyliśmy. Wróć jutro!” i pokazuje album. Jedną dodatkową
      sesję, z samymi powtórkami, odblokowuje „Pozwól na dodatkową sesję dziś”. Na koniec wróć do „Bez
      limitu”.
- [ ] Obrazki i dźwięki działają w trybie samolotowym.
- [ ] Gdy brakuje nagrań do następnej litery albo usuniesz nagranie litery, której dziecko się uczy,
      na ekranie startowym jest o tym zdanie dla rodzica, a „Postęp” mówi, że nowy materiał czeka na
      nagrania.

## Jak sprawdzić Etap 5 na tablecie

Na nowym profilu, przy jednej sesji dziennie, „Zjeżdżalnia” pojawia się zwykle ok. 11. dnia, „Ułóż
słowo” ok. 12., a czytanie słów z obrazkami ok. 22. (przy dwóch–trzech ok. 6., 7. i 11.). Szybciej:

1. Zapisz kopię zapasową (panel rodzica → „Kopia zapasowa”). Jeśli była już choć jedna sesja, usuń
   potem postęp („Ustawienia” → „Usuń postęp…”): litery A nie da się już zaznaczyć, a sylaby czekają,
   aż dziecko ją opanuje.
2. W „Ustawieniach” → „Litery, które dziecko już zna” zaznacz A, U, I, O, E, Y i M.
3. Nagraj wszystko z listy „Nagraj najpierw”, także sylaby: „Zjeżdżalnia” gra tylko głosem rodzica.
4. „Zjeżdżalnia” jest już w pierwszej sesji, „Ułóż słowo” ok. 2. dnia, a czytanie słów z obrazkami
   ok. 11. dnia (przy dwóch–trzech sesjach dziennie ok. 6.).
5. Po próbach wczytaj kopię, żeby dziecko zaczęło od swojego miejsca. Nagrania zostaną.

- [ ] „Zjeżdżalnia”: po dotknięciu strzałki (albo pierwszej litery) M zjeżdża, gdy słychać „mmm”,
      A – gdy słychać „aaa”, potem widać jeden kafelek MA i słychać „MA”.
- [ ] T, P, K, B, D, G i C nie mają osobnego dźwięku: litery zjeżdżają się w ciszy, potem słychać sylabę.
- [ ] „Ułóż słowo”: kafelek idzie za palcem **dziecka** bez opóźnienia, a miejsce pod nim się
      podświetla. Sylabę można upuścić na dowolne puste miejsce, do którego pasuje.
- [ ] Samo dotknięcie kafelka też działa: wchodzi do pierwszego pustego miejsca.
- [ ] Zła sylaba wraca i jest czytana, potem słychać całe słowo. Upuszczenie obok miejsc to nie
      błąd: kafelek po prostu wraca.
- [ ] Przeciągaj z dłonią opartą o ekran – na iPadzie i na Androidzie.
- [ ] **iPad:** przeciąganie palcem nie przewija ani nie „odbija” ekranu (automatyczne testy
      w WebKicie używają myszy, więc palec trzeba sprawdzić ręcznie).
- [ ] Wyjdź do ekranu początkowego, trzymając kafelek: po powrocie i ▶ kafelek leży na swoim
      miejscu, a błędu nie zapisano.
- [ ] Z włączoną opcją systemu „Ogranicz ruch” litery łączą się bez animacji.

## Jak sprawdzić Etap 6 na tablecie

> **Jeśli aplikacja jest już zainstalowana jako „Sówka”:** na iPadzie ikona na ekranie początkowym
> może zachować starą nazwę i obrazek. Nie usuwaj jej bez kopii zapasowej (panel rodzica → „Kopia
> zapasowa”) – z ikoną znika postęp i nagrania. Aplikacja w środku i tak pokaże kotka.

Zapisz najpierw kopię zapasową (panel rodzica), a po próbach ją wczytaj: naklejki, które zdobędziesz
w czasie testu, zostałyby w albumie dziecka.

- [ ] Po ▶ kotek macha i wita się, a na mapie widać poznane litery; po 4–5 sekundach samo zaczyna się
      pierwsze zadanie. ▶ na mapie (albo pulsująca wyspa) tylko to przyspiesza.
- [ ] Opanowane litery są złote z gwiazdką, bieżąca wyspa ma pulsującą obwódkę, nieznane mają „?”.
      Po gorszym dniu żadna wyspa nie traci koloru.
- [ ] Przerwana sesja po ▶ wraca prosto do zadania, bez mapy.
- [ ] Po złej odpowiedzi kotek „myśli” (łapka przy pyszczku), nie jest smutny.
- [ ] Nagroda: „Dostajesz naklejkę!”, naklejka wlatuje do albumu; za opanowaną literę druga naklejka
      i „Znasz już literkę …” z Twoim nagraniem; potem kotek macha: „Do zobaczenia!”.
- [ ] Posłuchaj nowej frazy „Dostajesz naklejkę!” (głos z syntezatora).
- [ ] Książeczka w lewym dolnym rogu ekranu startowego otwiera album: po lewej litery, po prawej
      naklejki; strzałki przewracają strony (od 13. naklejki), domek wraca na początek.
- [ ] Po ilu sesjach dziecko samo odkłada tablet? Gdy trudno mu skończyć, ustaw „Jedna dziennie”.

## Jak sprawdzić poziomy 6 i 7 na tablecie

Dziecko dojdzie do nich po ok. czterech miesiącach (przy trzech sesjach dziennie po niecałych dwóch),
więc od razu sprawdzisz tylko dwa pierwsze punkty.
Zapisz przed nimi kopię zapasową, a potem ją wczytaj.

- [ ] Panel rodzica → „Nagrania”: na dole są dwie zwinięte części „Na później”. Nagraj SZ, CZ, Ś i Ć
      według wskazówek przy wierszach: czy słychać różnicę między SZ i Ś oraz CZ i Ć?
- [ ] Zaznacz SZ jako znaną literę („Ustawienia”): w następnej nowej sesji jest „Gdzie jest…?”
      z kafelkiem SZ.
- [ ] Gdy program dojdzie do Ł: część „Na później” z jej dźwiękami otwiera się sama, a na mapie jest
      nowa kraina.
- [ ] „Poznaj literkę” dla SZ: „Te dwie literki razem to”, Twoje „szszsz”, „jak”, „szalik”.
- [ ] „Ułóż słowo” z długimi kafelkami (NIEDŹWIEDŹ, NOŻYCZKI): kafelki się mieszczą i dają się
      przeciągać palcem dziecka.

## Jak sprawdzić małe litery na tablecie

Dziecko dojdzie do nich po poziomie 5. Żeby zobaczyć je od razu, zapisz kopię zapasową, zrób próby
i wczytaj ją z powrotem.

- [ ] „Ustawienia” → „Litery, które dziecko już zna”: zaznacz A, M, T i ich małe litery (głoski muszą
      być nagrane). W następnej nowej sesji jest „Gdzie jest…?” z kafelkami „a”, „m”, „t”.
- [ ] Czy dziecko widzi, że „A” i „a” to ta sama literka? Litera, którą opanuje w obu kształtach, ma
      w albumie naklejkę „A a”.
- [ ] „Ustawienia” → „Wielkie i małe litery” → „Tylko wielkie”: w następnej nowej sesji nie ma małych liter.

## Jak sprawdzić zdania na tablecie

Pierwsze zdanie pojawia się samo, gdy dziecko opanuje słowa, z których się składa: przy jednej sesji
dziennie zwykle w drugim miesiącu, przy dwóch–trzech w trzecim tygodniu, a potem najwyżej jedno w sesji.

- [ ] „MAMA MA LODY.” i dwa obrazki, każdy z dwóch części: kto i co. Od czwartego zdania obrazki są trzy.
- [ ] 💡 czyta zdanie słowo po słowie i podświetla to, które słychać. Czy dziecko z tej pomocy korzysta,
      zamiast zgadywać z obrazków?
- [ ] Bez dotykania polecenie wraca dopiero po ok. 20 s. Czy dziecko zdąży przeczytać całe zdanie?
- [ ] Po dobrym obrazku słychać całe zdanie. Czy głos jest dla dziecka zrozumiały?
- [ ] Czy dziecko rozumie obrazek złożony z dwóch części („kot” i „ryba” to „Kot je rybę”)?

## Jak sprawdzić pisanie palcem na tablecie

Zadanie jest zaraz po „Poznaj literkę”, a w sesji bez nowej litery w jej połowie. Przeglądarkowe testy
prowadzą kłębek „palcem” tylko w Chromium, więc iPada warto sprawdzić ręką.

- [ ] Łapka kotka pokazuje, jak się pisze literę, potem „Teraz ty! Prowadź kłębek palcem.” Można zacząć,
      zanim skończy.
- [ ] Kłębek idzie za palcem i zostawia nitkę; po całej literze słychać Twoją głoskę.
- [ ] Oderwij palec w połowie i dotknij obok litery: kłębek czeka i podskakuje. Po ok. 8 s łapka pokazuje
      resztę; tak samo, gdy próbujesz w złą stronę.
- [ ] Połóż na ekranie dłoń i prowadź kłębek palcem drugiej ręki: dalej idzie za palcem.
- [ ] Czy kolejność kresek jest taka, jakiej dziecko uczy się w przedszkolu (np. „E”, „M”, „a”)?
- [ ] „Ustawienia” → „Pisanie liter palcem”: po wyłączeniu nie ma już pisania, także w przerwanej
      sesji.

## Jak sprawdzić własne słowa na tablecie

Słowo, które dodasz i nagrasz, dziecko najpierw tylko słyszy: „Na jaką literkę zaczyna się…?”.
Pierwszy raz w jednej z najbliższych sesji (a gdy nie zna jeszcze pierwszej litery, zaraz po jej
wprowadzeniu), potem mniej więcej co dwa tygodnie. W sesji jest zwykle jedno takie słowo. Słów, które
zaczynają się inną głoską, niż mówi litera (miękko, jak Piotr albo Nina, albo od Y), w tym zadaniu nie
ma. Układać słowo dziecko zacznie dopiero, gdy opanuje wszystkie litery.

- [ ] Panel rodzica → „Słowa” → „Dodaj słowo”: wpisz imię dziecka. Czy kafelki dzielą je tak, jak je
      mówicie? Podział zmienia dotknięcie miejsca między literami.
- [ ] „Wybierz zdjęcie”: zrób zdjęcie tabletem albo wybierz je z galerii. Na podglądzie widać je całe
      i nie jest obrócone.
- [ ] Nagraj słowo i sylaby, o które prosi panel, tak jak mówisz na co dzień.
- [ ] Panel mówi, na jakie litery słowo czeka, a gdy słowo jest z wyższego poziomu niż dziecko, także
      od którego poziomu będzie dostępne i na którym jest dziecko.
- [ ] W jednej z najbliższych sesji, gdy dziecko zna już „Z”: „To jest… Zosia. Na jaką literkę zaczyna
      się to słowo?” z Twoim zdjęciem i głosem.
- [ ] Gdy panel napisze „Wszystkie litery opanowane”: słowo jest w „Ułóż słowo”, ze zdjęciem.
- [ ] Zrób kopię zapasową: w podsumowaniu przy wczytywaniu są „dodane słowa”.

## Jak sprawdzić Etap 7 na tablecie

- [ ] Po przytrzymaniu kłódki przez 3 s pojawia się pytanie o wynik mnożenia zapisanego słowami
      („trzy razy siedem”). Zły wynik blokuje bramkę na 30 s, także po wyjściu domkiem i ponownym
      przytrzymaniu.
- [ ] Daj bramkę dziecku: czy nie umie jej przejść i samo wraca domkiem?
- [ ] „Postęp”: stany liter zgadzają się z tym, co widzisz przy dziecku; w kalendarzu są dni z sesją.
- [ ] „Postęp” → „Tydzień”: raport zgadza się z tym, co pamiętasz z ostatnich dni; ‹ pokazuje
      wcześniejsze tygodnie.
- [ ] „Ustawienia”: imię, długość sesji, głośność i mapa zostają po zamknięciu aplikacji.
- [ ] iPad: po dotknięciu pola z imieniem ekran się nie powiększa, a klawiatura go nie zasłania.
- [ ] Głośność słychać po „Posłuchaj” i w następnej sesji.
- [ ] Zaznacz znaną literę (z nagraną głoską): w następnej nowej sesji pojawia się w powtórkach.
- [ ] Zrób kopię, usuń postęp, sprawdź w „Postęp”, że literki są „nowa” (zaznaczone jako znane:
      „w nauce”), a kalendarz jest pusty, wczytaj kopię – album i postęp wracają.

## Odbiór: test na tablecie z dzieckiem

Testy automatyczne sprawdzają całą sesję, tryb samolotowy, aktualizację i warunki instalacji, ale nie
sprawdzą prawdziwego tabletu ani tego, czy dziecko rozumie polecenia. Zrób to w tej kolejności.

**1. Przygotowanie (rodzic, raz)**

- [ ] Zainstaluj aplikację i uruchom ją z ikony z internetem. Po ok. minucie panel rodzica →
      „O aplikacji” pokazuje „Działanie offline: gotowe”.
- [ ] Nagraj listę „Nagraj najpierw” (potem resztę) i zrób kopię zapasową.
- [ ] Odsłuchaj na komputerze słowa, które najsłabiej wypadły w automatycznym sprawdzeniu wymowy
      (`public/audio/words/`): duch, ucho, but, ges, nuty, ananasy, buty, kon, pedzel, dzwig, jajo,
      mucha. Źle wymówione popraw w `scripts/audio/overrides.ts` („Generowanie dźwięków”).
- [ ] Włącz tryb samolotowy, zamknij aplikację i otwórz ją z ikony: ▶ zaczyna sesję, są obrazki
      i dźwięk. Pierwsza sesja ma tylko 3 zadania i pisanie: literę A i dwa zadania na słuch.
- [ ] Posłuchaj poleceń: czy głos jest zrozumiały i nigdzie nie czyta nazwy litery. Następne sesje
      możesz zacząć od razu; pełne 20 zadań mają, gdy zaznaczysz znane litery („Jak sprawdzić Etap 5”).
- [ ] iPad z wyciszonym dzwonkiem: dźwięk nadal słychać. Jeśli nie, zapisz model i wersję systemu.
- [ ] Obróć tablet pionowo: nakładka „Obróć tablet”. Szczypanie, przesuwanie i podwójne dotknięcie
      nie powiększają ekranu.
- [ ] Dotykaj tak jak dziecko: przytrzymaj kafelek przez sekundę, przesuń po nim palec o ok. 3 mm,
      oprzyj dłoń o brzeg ekranu i dotknij drugą ręką. Za każdym razem to jedna odpowiedź
      (przesunięcie o pół centymetra i więcej to już nie dotknięcie).
- [ ] Na koniec oddaj dziecku początek programu: wczytaj kopię sprzed prób albo wybierz „Ustawienia” →
      „Usuń postęp…” → „Usuń postęp na zawsze” (nagrania zostają) i odznacz litery zaznaczone na
      próbę. Dziecko zaczyna wtedy od litery A.

**2. Trzy sesje z dzieckiem w trzy różne dni (13.2)**

Siedź obok i milcz. Pomoc to każde słowo, gest albo dotknięcie; zapisz ich liczbę i miejsce.
Pierwsze sesje są krótkie (3 zadania, potem ok. 7 i 13), bo dziecko poznaje dopiero pierwsze litery.
Gdy dziecko chce jeszcze jedną tego samego dnia, może ją zrobić; w tabeli zapisz pierwszą.

| Dzień | Pomoc (ile razy, gdzie) | Czas od ▶ do naklejki | Uwagi |
| ----- | ----------------------- | --------------------- | ----- |
| 1     |                         |                       |       |
| 2     |                         |                       |       |
| 3     |                         |                       |       |

- [ ] Dziecko samo przechodzi od ▶ do naklejki: 0 pomocy w trzech sesjach.
- [ ] Rozumie każde polecenie bez pomocy. Jeśli nie: które zadanie i co zrobiło zamiast tego?
- [ ] Trafia palcem w kafelki i 🔊; dłoń oparta o ekran nic nie psuje.
- [ ] Rozpoznaje obrazki (sam obrazek, bez słowa). Zapisz te, które nazywa inaczej.
- [ ] Zły kafelek go nie smuci ani nie bawi bardziej niż dobry.
- [ ] Nie przechodzi bramki rodzica, a po jednej lub kilku sesjach samo odkłada tablet. Jeśli to
      trudne, wybierz „Ustawienia” → „Sesje w ciągu dnia” → „Jedna dziennie”.

**3. Po ok. 15 sesjach (13.3)**

- [ ] Panel rodzica → „Postęp”: „Sesja trwa zwykle ok. … min” mieści się w 4–10. Pierwszych dziesięć
      sesji trwa 1–4 minuty i tak ma być: materiału jest mało (G8).
- [ ] Za długo: wybierz krótką sesję w „Ustawieniach”. Za krótko, choć sesje mają już po 20 zadań:
      zwiększ `session.length.normal` w `src/engine/params.ts` i uruchom `npm run simulate`.
- [ ] „Ułóż słowo” (przy jednej sesji dziennie zwykle od drugiego tygodnia, przy kilku po tygodniu):
      dziecko trafia klockiem w miejsce i wie, co ułożyć.
- [ ] Czytanie słów z obrazkami (przy jednej sesji dziennie zwykle od czwartego tygodnia, przy kilku
      od drugiego): samo czyta słowo i wybiera obrazek.
- [ ] Stany liter w tabeli zgadzają się z tym, co dziecko umie; najwyżej jedna nowa litera dziennie (poza
      pierwszymi trzema).
- [ ] Zrób nową kopię zapasową.

## Test na prawdziwym tablecie przed wdrożeniem

Service worker, instalacja i trwała pamięć działają tylko w bezpiecznym kontekście (HTTPS albo
`localhost`). Najpierw zbuduj i uruchom wersję produkcyjną:

```bash
npm run build && npm run preview
```

- **Android:** podłącz tablet kablem USB (z włączonym debugowaniem USB), w Chrome na komputerze
  otwórz `chrome://inspect/#devices` → **Port forwarding**: port `4173` → `localhost:4173`.
  Na tablecie otwórz w Chrome `http://localhost:4173` – `localhost` jest bezpiecznym kontekstem.
- **iPad:** raz zainstaluj program `cloudflared` od Cloudflare (na macOS: `brew install
  cloudflared`; nie używaj `npx cloudflared` – ten pakiet npm to nieoficjalna nakładka, która
  pobiera i uruchamia program w dowolnej, nieprzypiętej wersji). Potem w drugim terminalu uruchom

  ```bash
  cloudflared tunnel --url http://localhost:4173
  ```

  i otwórz na iPadzie wypisany tymczasowy adres `https://….trycloudflare.com` (ta domena jest
  dozwolona w `vite.config.ts`). Uwaga: adres jest publiczny dla każdego, kto go zna, a każde
  uruchomienie daje nowy adres (origin), więc dane z takiego testu są oddzielone od zainstalowanej
  aplikacji dziecka.

## Dokumentacja

- [SPEC.md](SPEC.md) – specyfikacja
- [ANALIZA.md](ANALIZA.md) – analiza i uzasadnienie
- [docs/HOSTING.md](docs/HOSTING.md) – hosting, adres i zasady dla innych stron konta
- [docs/UWAGI-DO-SPECYFIKACJI.md](docs/UWAGI-DO-SPECYFIKACJI.md) – uwagi i decyzje do specyfikacji
- [CLAUDE.md](CLAUDE.md) – zasady projektu
