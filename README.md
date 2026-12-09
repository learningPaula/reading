# Czytam z Sówką

Aplikacja PWA do codziennej, krótkiej nauki czytania po polsku dla 5-latka. Działa na tablecie
jak zwykła aplikacja (iPad: Safari → ekran początkowy, Android: Chrome → „Zainstaluj aplikację”),
także bez internetu. Dziecko nie musi nic czytać – polecenia są dźwiękowe, a wszystkie dane
zostają na tablecie.

Specyfikacja: [SPEC.md](SPEC.md), uzasadnienie: [ANALIZA.md](ANALIZA.md), zasady pracy nad kodem:
[CLAUDE.md](CLAUDE.md).

Stan: **Etap 1 – szkielet** (ekran startowy z odblokowaniem dźwięku, blokada gestów, układ
poziomy, instalacja jako PWA, działanie offline, wdrożenie na GitHub Pages).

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
poziomo) i `ipad` (WebKit, iPad Pro 11 poziomo). Service worker i tryb offline da się sprawdzić
tylko w Chromium.

## Pełne sprawdzenie

```bash
npm run check
```

Kolejno: lint (ESLint + Prettier), typy (`tsc`), testy jednostkowe, build i budżet rozmiaru
(cała paczka w `dist/` bez plików audio ≤ 500 KB po kompresji gzip,
`scripts/check-bundle-size.mjs`). CI w GitHub Actions uruchamia te same kroki oraz testy e2e.

## Wdrożenie na GitHub Pages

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

Własna domena działa bez zmian w kodzie: workflow pobiera ścieżkę bazową z
`actions/configure-pages` (`/<repozytorium>` dla strony projektu, pustą dla własnej domeny)
i przekazuje ją do buildu jako `BASE_PATH`.

**Ostateczny adres wybierz, ZANIM rodzic cokolwiek nagra.** Postęp i nagrania należą do adresu
(originu) aplikacji: po zmianie adresu tablet traktuje ją jak nową aplikację, więc przeniesienie
danych wymaga eksportu, ponownej instalacji i importu. Szczegóły: [docs/HOSTING.md](docs/HOSTING.md).

## Instalacja na tablecie

Te same wskazówki pokazuje panel rodzica (przytrzymaj kłódkę w prawym górnym rogu przez 3 sekundy):

- iPad (Safari): Udostępnij → „Dodaj do ekranu początkowego”, zostaw włączone „Otwórz jako
  aplikację” → uruchom ikonę „Sówka”. Twórz tylko jedną ikonę i nie usuwaj jej: postęp i nagrania
  należą do tej ikony.
- Android (Chrome): menu ⋮ → „Zainstaluj aplikację” (nie „Dodaj skrót”).
- Cały ekran: na iPadzie z iPadOS 26 lub nowszym wybierz w ustawieniach wielozadaniowości tryb,
  w którym aplikacje zajmują cały ekran (nie aplikacje w oknach ani Stage Manager) – wtedy
  kontrolki okna nie zasłaniają lewego górnego rogu. Na Androidzie nie otwieraj aplikacji na
  podzielonym ekranie ani w wyskakującym okienku.
- Test offline: uruchom zainstalowaną aplikację z internetem i poczekaj, aż „Działanie offline”
  pokaże „gotowe”. Potem zamknij ją, włącz tryb samolotowy i otwórz ponownie z ikony.
- Brak dźwięku? Podgłośnij tablet, sprawdź tryb cichy i dotknij ▶ na ekranie startowym.
- Napis „Obróć tablet poziomo”: ekran się nie obraca? Wyłącz blokadę orientacji w Centrum
  sterowania / szybkich ustawieniach. Tablet leży poziomo, a napis nie znika? Aplikacja jest
  w oknie lub na podzielonym ekranie – otwórz ją na całym ekranie.
- Żeby dziecko nie wyszło z aplikacji: iPad – Dostęp nadzorowany (Ustawienia → Dostępność;
  uruchom w poziomie i wyłącz „Ruch”, wtedy ekran się nie obraca); Android – blokada obrotu
  i Przypinanie aplikacji z PIN-em (Ustawienia → Bezpieczeństwo).

## Jak sprawdzić Etap 1 na tablecie

- [ ] Ikona „Sówka” jest na ekranie głównym (początkowym).
- [ ] Aplikacja otwiera się bez pasków przeglądarki: Android – na pełnym ekranie; iPad – jako
      osobna aplikacja z widocznym paskiem stanu (to oczekiwane, iPad nie pozwala go ukryć).
- [ ] ▶ odtwarza krótki dźwięk, a sowa podskakuje – także wtedy, gdy iPad jest w trybie cichym.
- [ ] W pionie widać nakładkę „Obróć tablet poziomo”.
- [ ] iPad z iPadOS 26+: w trybie wielozadaniowości, w którym aplikacje zajmują cały ekran,
      aplikacja wypełnia ekran, w lewym górnym rogu nie ma kontrolek okna, a w poziomie nie
      widać nakładki „Obróć tablet poziomo”.
- [ ] Szczypanie (powiększanie), długie przytrzymanie (menu), zaznaczanie tekstu i podwójne
      stuknięcie (powiększanie) nic nie robią.
- [ ] W karcie Chrome przeciągnięcie palcem w dół od górnej krawędzi nie odświeża strony.
- [ ] Przytrzymaj kłódkę palcem 3 s i puść – panel rodzica zostaje otwarty (na iPadzie sprawdź
      w zainstalowanej aplikacji i w karcie Safari).
- [ ] Panel rodzica (przytrzymaj kłódkę przez 3 sekundy) pokazuje „Tryb uruchomienia: aplikacja
      z ekranu głównego” (na Androidzie z dopiskiem „(pełny ekran)”), „Działanie offline: gotowe”
      i „Trwała pamięć: tak”.
- [ ] Zamknij aplikację, włącz tryb samolotowy i otwórz ją ponownie z ikony → działa.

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
- [docs/HOSTING.md](docs/HOSTING.md) – hosting i wybór adresu
- [docs/UWAGI-DO-SPECYFIKACJI.md](docs/UWAGI-DO-SPECYFIKACJI.md) – uwagi i decyzje do specyfikacji
- [CLAUDE.md](CLAUDE.md) – zasady projektu
