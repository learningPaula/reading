# Hosting: GitHub Pages czy Cloudflare?

Stan na 2026-12-09; fakty sprawdzone w dokumentacji i pomiarami (`curl`). Odpowiedzi naszej strony zmierzono 2026-12-22. Tego dnia właściciel wybrał też adres: wariant C (rozdział 2).

## 1. Werdykt

GitHub Pages wystarczy, Cloudflare nie jest potrzebny, bo aplikacja nie potrzebuje serwera. Nie trzeba reguł przepisywania adresów (rewrites), bo ekrany przełącza stan Reacta. Nie trzeba własnych nagłówków: CSP wystarczy jako znacznik `<meta>`, a COOP/COEP, `Permissions-Policy` i `Service-Worker-Allowed` nie są potrzebne. Mikrofon, service worker i trwała pamięć wymagają tylko HTTPS, więc działają na każdym hostingu z HTTPS, a GitHub Pages daje HTTPS za darmo, także dla własnej domeny.

Liczyły się dwie decyzje. Najważniejsza to adres aplikacji (origin): przeglądarka przechowuje wszystkie dane aplikacji na tablecie — postęp, log odpowiedzi i nagrania rodzica — osobno dla każdego originu. Adres jest wybrany i ma się nie zmieniać: strona projektu na obecnym koncie (wariant C). Dzieli origin z innymi stronami tego konta, więc obowiązują zasady z rozdziału 2. Druga decyzja to widoczność repozytorium: na GitHub Free repozytorium strony Pages musi być publiczne, więc nigdy nie commituj danych osobowych (rozdział 3). Prywatne repozytorium bez zmiany adresu daje płatny GitHub Pro; darmowy Cloudflare (rozdział 4) to nowy adres, czyli przenoszenie danych.

## 2. Najważniejsza decyzja: adres aplikacji (origin)

**Decyzja z 2026-12-22: aplikacja zostaje pod obecnym adresem, `https://<użytkownik>.github.io/<repo>/` (wariant C).** Nic nie kosztuje i niczego nie trzeba przenosić. Cena to origin wspólny z innymi stronami konta. Tego dnia było ich siedem i żadna nie koliduje: używają tylko `localStorage` pod własnymi kluczami, a aplikacja nie używa go wcale; nie mają service workerów, Cache Storage, IndexedDB ani skryptów z innych serwerów.

### Zasady dla wspólnego adresu

**Adres.** Nie zmieniaj nazwy konta ani repozytorium, nie usuwaj repozytorium, nie przenoś go na inne konto ani do organizacji i nie rób z niego prywatnego (GitHub Free publikuje tylko z publicznych). Nie ustawiaj własnej domeny w tym repozytorium ani na stronie użytkownika. Skutek zmiany adresu opisuje podrozdział „Co daje i co odbiera adres”.

**Druga kopia tej aplikacji** (testowa albo dla drugiego dziecka) nie może stać na tym koncie: na Androidzie otwiera tę samą bazę, więc zmienia albo kasuje postęp dziecka. Testuj przez tunel (rozdział 7) albo na innym koncie.

**Inne strony tego konta.** Każda ma na tablecie tę samą pamięć co aplikacja. Zasada do wklejenia, gdy prosisz AI o nową stronę albo piszesz ją sam:

> Ta strona dzieli origin z inną aplikacją. Kasuj tylko własne dane: cache o nazwach zaczynających się od przedrostka tej strony, bazy IndexedDB i klucze `localStorage`, które sama utworzyła, i rejestrację service workera z własnym zakresem. Nigdy nie kasuj „wszystkich innych” cache, nie wyrejestrowuj wszystkich service workerów, nie usuwaj wszystkich baz i nie wywołuj `localStorage.clear()`. Nie dołączaj skryptów z innych serwerów. Strona użytkownika (`<użytkownik>.github.io`, bez ścieżki) w ogóle nie rejestruje service workera, także przez gotowe wtyczki PWA.

Popularny fragment `caches.keys()` z kasowaniem wszystkiego poza bieżącym cache łamie tę zasadę. Poprawnie:

```js
const PREFIX = 'nazwa-repozytorium-'; // inny na każdej stronie
const CACHE = `${PREFIX}v2`;
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});
```

Skrypt na którejkolwiek z tych stron może też odczytać nagrania i imię dziecka, a na Androidzie używać mikrofonu bez pytania, gdy aplikacja dostała na niego zgodę. Stąd zakaz cudzych skryptów (reklamy, statystyki, biblioteki z CDN).

**Strona użytkownika** (repozytorium `<użytkownik>.github.io`) może powstać, ale bez service workera (jego zakres objąłby wszystkie strony konta) i bez własnej domeny.

**Tablet z Androidem.** Pamięć jest wspólna z kartami Chrome, więc nie czyść w Chrome plików cookie i danych witryn ani danych aplikacji Chrome w ustawieniach Androida. Na iPadzie ten problem nie istnieje: aplikacja z ekranu początkowego ma pamięć oddzieloną od Safari, więc inne strony konta otwierane w Safari jej nie dosięgną.

Co się stanie, gdy inna strona złamie zasadę (sprawdzone 2026-12-22 w Chromium i WebKicie):

| Inna strona kasuje | Skutek | Ratunek |
|---|---|---|
| cudze cache | aplikacja nie otwiera się bez internetu | sama pobiera pliki od nowa, gdy otworzysz ją z internetem; zostaw ją otwartą (ok. minuty), aż panel zamiast „Działanie offline: jeszcze nie” pokaże „gotowe” |
| rejestracje service workerów | jak wyżej | sama rejestruje się od nowa z internetem: przy uruchomieniu, a otwarta przy powrocie do niej, po powrocie internetu i co godzinę |
| bazy IndexedDB | znikają postęp, ustawienia i nagrania | tylko kopia zapasowa |
| `localStorage` | nic | – |

### Co daje i co odbiera adres

Origin to schemat, host i port, np. `https://czytanie.<twoja-domena>.pl`; ścieżka do niego nie należy. Do originu przeglądarka przypisuje IndexedDB (postęp, log, nagrania), Cache Storage (pliki do pracy offline), rejestrację service workera, zgodę na trwałą pamięć (`navigator.storage.persist()`) i zgodę na mikrofon. Liczy się adres, nie dostawca hostingu.

Zmiana adresu to migracja danych:

- Aplikacja zainstalowana z nowego adresu startuje z pustą pamięcią. Postęp i nagrania zostają przy starym adresie.
- Jedyna droga przeniesienia: eksport w starej aplikacji, instalacja nowej, import. Na iPadzie eksportuj w zainstalowanej aplikacji, bo jej pamięć jest oddzielona od Safari.
- Gdy dodasz własną domenę później, stary adres na GitHub Pages odpowiada przekierowaniem 301 (zmierzone). Przeglądarka pobiera skrypt service workera w trybie przekierowań `error` (specyfikacja Service Workers), więc każde sprawdzenie aktualizacji w starej aplikacji kończy się błędem. Stara aplikacja dalej działa z cache, ale zostaje zamrożona na starej wersji, a dane zostają tylko w niej.
- Po zmianie nazwy konta albo repozytorium stary adres zwraca 404, bez przekierowania. Zwolnioną nazwę konta może zająć ktoś obcy, a jego strona pod tym samym adresem mogłaby odczytać dane aplikacji.

Poniżej warianty, które były do wyboru, od najbardziej odizolowanego; przydadzą się tylko wtedy, gdy adres jednak trzeba będzie zmienić. W każdym z nich workflow sam bierze ścieżkę bazową buildu (Vite `base`, zmienna `BASE_PATH`) z `actions/configure-pages`, więc nie zmieniasz kodu.

### Wariant A: własna subdomena w repozytorium aplikacji

Adres `https://czytanie.<twoja-domena>.pl`, Vite `base` = `/`.

- Plusy: odizolowany origin, niezależny od hostingu. Późniejsza przeprowadzka to zmiana DNS, a nie migracja danych (rozdział 4). Domena ustawiona w repozytorium aplikacji ma pierwszeństwo przed domeną strony użytkownika, więc tamto ustawienie jej nie zmieni.
- Minusy: koszt rejestracji domeny. Domena musi być opłacona i zweryfikowana przez cały czas używania aplikacji. Wygasła albo przejęta domena pozwoliłaby uruchomić w tym originie cudzy kod, który odczyta nagrania.

Co ustawić:

1. Zweryfikuj domenę na GitHubie, zanim dodasz ją do repozytorium (instrukcja: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages). GitHub zaleca to, żeby nikt nie przejął domeny.
2. W repozytorium: Settings → Pages → Custom domain: `czytanie.<twoja-domena>.pl`.
3. U swojego dostawcy DNS dodaj rekord `CNAME`: `czytanie` → `<użytkownik>.github.io`.
4. Poczekaj, aż GitHub sprawdzi DNS i wystawi certyfikat Let's Encrypt. Potem włącz **Enforce HTTPS**.
5. Uruchom ręcznie ponowne wdrożenie (wyzwalacz `workflow_dispatch`, rozdział 8, krok 4), żeby build dostał ścieżkę bazową `/`.
6. Nie dodawaj pliku `CNAME` do repozytorium. Przy wdrożeniu z Actions GitHub go nie tworzy, a istniejący ignoruje.

Wybierz raz: subdomena, `www` i domena główna (apex) to różne originy. Nigdy nie przełączaj się później między apex a `www`: GitHub przekierowuje między nimi (gdy oba mają rekordy DNS), a przekierowanie zamraża zainstalowaną aplikację. Pełna nazwa domeny musi mieć mniej niż 64 znaki. Instaluj tylko z adresu na własnej domenie; `https://<użytkownik>.github.io/<repo>/` będzie na nią przekierowywać.

### Wariant B: darmowa organizacja GitHub tylko dla tej aplikacji

Repozytorium `<org>.github.io`, adres `https://<org>.github.io`, Vite `base` = `/`.

- Plusy: zero kosztów i własny origin. GitHub Free dla organizacji obejmuje Pages w publicznych repozytoriach. Każde konto, także organizacja, ma jedną stronę `<konto>.github.io`.
- Minusy: origin zależy od GitHuba i od nazwy organizacji. Zmiana nazwy albo przeprowadzka do innego hostingu to nowy origin, czyli eksport i import.
- Co ustawić: załóż organizację, a w niej publiczne repozytorium o nazwie dokładnie `<org>.github.io`. Nie publikuj w tej organizacji innych stron Pages: strony projektów `https://<org>.github.io/<repo>/` miałyby ten sam origin. Nie dodawaj później własnej domeny, bo to też zmiana originu.

### Wariant C: strona projektu `https://<użytkownik>.github.io/<repo>/` (wybrany)

Vite `base` = `/<repo>/`. Najprostszy, ale najmniej odizolowany. Skąd wzięły się zasady na początku rozdziału:

- Strona użytkownika i wszystkie strony projektów konta mają jeden origin `https://<użytkownik>.github.io`; różnią się tylko ścieżką. Dzielą IndexedDB, Cache Storage, limit miejsca i uprawnienia, w tym mikrofon.
- Zakres service workera (`/<repo>/`) nie chroni danych. Specyfikacja Service Workers mówi, że ograniczenie ścieżki nie jest twardą granicą bezpieczeństwa; są nią tylko originy. Skrypt z każdej innej strony Pages tego konta może odczytać albo skasować postęp i nagrania lub wyrejestrować service workera aplikacji.
- Chrome przy odinstalowaniu jednej z aplikacji proponuje wyczyszczenie danych, a to czyści dane wszystkich aplikacji na tym originie.
- Własna domena ustawiona dla strony użytkownika domyślnie obejmuje każdą stronę projektu bez własnej domeny. Aplikacja trafiłaby pod `<domena>/<repo>`, czyli na nowy origin, choć w jej repozytorium nic się nie zmieniło.

Gdyby adres trzeba było kiedyś zmienić: wariant A, jeśli masz domenę, w przeciwnym razie B. Darmową alternatywą poza GitHubem jest projekt Workers na `<worker>.<subdomena-konta>.workers.dev` (rozdział 4): też osobny origin, ale związany z Cloudflare i nazwą konta. Kolejność: kopia zapasowa w starej aplikacji, zmiana adresu na GitHubie, instalacja z nowego adresu, wczytanie kopii, a dopiero na końcu usunięcie starej ikony. Obie ikony wyglądają tak samo; gdy stary adres już nie działa, stara to ta, w której „Sprawdź aktualizacje” kończy się komunikatem „nie udało się”.

## 3. Ograniczenia GitHub Pages i czy nam przeszkadzają

Pomiary `curl` z 2026-12-09 dotyczą publicznych stron GitHub Pages (`mdn.github.io`, `github.github.io/choosealicense.com`). Nasza strona odpowiada tak samo (zmierzone 2026-12-22: typy plików, `max-age=600`, `http://` → `301` na `https://`). Po zmianie adresu powtórz pomiar (rozdział 8).

| Ograniczenie | Fakt | Wpływ na aplikację |
|---|---|---|
| Brak własnych nagłówków | Nie ma `_headers`, `.htaccess` ani ustawień. Zespół GitHuba pisał w 2023 r., że jedyną drogą jest znacznik meta, a w 2024 r., że temat nie jest priorytetem. Typów MIME (z `mime-db`) nie da się zmienić. | CSP trafia do buildu jako `<meta http-equiv="Content-Security-Policy">` i blokuje żądania do innych originów. Meta nie obsługuje `frame-ancestors`, `sandbox`, `report-uri` ani `report-to` i nie obejmuje `sw.js` (CSP workera daje tylko nagłówek odpowiedzi). Tracimy ochronę przed osadzaniem w ramce, raporty naruszeń i CSP service workera. To do przyjęcia: serwer nie ma akcji ani sekretów. |
| `Cache-Control: max-age=600` | Ten sam nagłówek dla HTML, `sw.js`, manifestu, MP3, SVG i WOFF2 (zmierzone), do tego `ETag` i odpowiedź 304. Nie da się go zmienić. GitHub podaje, że publikacja zmian trwa do 10 minut. | Przy sprawdzaniu aktualizacji `sw.js` omija cache HTTP (domyślne `updateViaCache: 'imports'`), a Workbox pobiera pliki z rewizją z `cache: 'reload'`. Nowa wersja jest dostępna najpóźniej ok. 10 minut po wdrożeniu. Tablet pobiera ją w tle przy sprawdzeniu aktualizacji (przy otwarciu aplikacji, powrocie do niej, po powrocie internetu, co godzinę i przy wejściu do panelu rodzica) i od razu zapisuje jej pliki w cache. Przycisk „Zainstaluj aktualizację” w panelu rodzica (`registerType: 'prompt'`) tylko ją włącza. Aplikacji nie trzeba zamykać na czas wdrożenia. Gdy tablet trafi na mieszankę starych i nowych plików, pobieranie się nie uda (pliki JS i CSS zmieniają nazwę razem z treścią, a stronę sprawdza suma kontrolna: src/config/precache.ts) i otwarta aplikacja powtarza je co 30 s; działa dalej wersja, która jest na tablecie. Wyjątek: dźwięk albo obrazek podmieniony pod tą samą nazwą mógłby zapisać się stary i zostać do swojej następnej zmiany. |
| Brak reguł przepisywania adresów (rewrites) | Nieznana ścieżka zwraca 404 (opcjonalnie własny `404.html`). Katalog bez końcowego `/` dostaje 301. Wielkość liter w ścieżce ma znaczenie (zmierzone). | Bez znaczenia: ekrany to stan Reacta, aplikacja startuje zawsze z `start_url`, a po instalacji service worker podaje `index.html` dla każdej nawigacji w swoim zakresie. Nazwy plików zasobów: tylko ASCII i stała wielkość liter, bo domyślny dysk macOS jej nie rozróżnia. |
| Rozmiar i transfer | Strona do 1 GB, repozytorium zalecane do 1 GB, miękki limit transferu 100 GB na miesiąc, wdrożenie przerywane po 10 minutach, możliwe odpowiedzi HTTP 429. Miękki limit 10 buildów na godzinę nie dotyczy własnego workflow Actions. | Bez znaczenia: aplikacja waży ok. 2 MB i działa na jednym tablecie, rzędy wielkości poniżej limitów. |
| Publiczne repozytorium (GitHub Free) | Na GitHub Free Pages działa tylko z publicznego repozytorium. Strona jest publiczna nawet z prywatnego repozytorium; strony z kontrolą dostępu daje tylko GitHub Enterprise Cloud dla organizacji. | Kod, wygenerowane MP3 i dokumenty są publiczne, ale strona i tak jest publiczna. Nie commituj danych osobowych: imienia dziecka (także jako wygenerowanego audio), nagrań rodziny, zdjęć. Te dane zostają w IndexedDB na tablecie. |
| Logowanie IP | GitHub zapisuje i przechowuje adres IP każdego odwiedzającego, zalogowanego czy nie, ze względów bezpieczeństwa. | Każde otwarcie aplikacji online i każde sprawdzenie aktualizacji pokazuje GitHubowi domowy adres IP, jak przy każdym hostingu. Aplikacja nie wysyła żadnych danych, ale sama sprawdza aktualizacje (przy powrocie do niej, po powrocie internetu, co godzinę i przy wejściu do panelu rodzica, a po nieudanej próbie i dopóki brakuje plików co 30 s), czyli pobiera `sw.js`. Te żądania widać w DevTools, więc kryterium SPEC §13 pkt 8 nie da się spełnić dosłownie na żadnym hostingu (nowe brzmienie w [UWAGI-DO-SPECYFIKACJI.md](UWAGI-DO-SPECYFIKACJI.md)). |
| Warunki użycia | Pages nie służy do prowadzenia biznesu online, sklepu internetowego ani komercyjnego SaaS. Nie należy go używać do wrażliwych transakcji (hasła, numery kart). | Niekomercyjna aplikacja rodzinna mieści się w warunkach. |
| Jedna strona na repozytorium | Repozytorium ma jedną stronę Pages, konto jedną stronę użytkownika albo organizacji. | Kopia testowa (staging) wymaga drugiego repozytorium albo lokalnego tunelu (rozdział 7). Drugie repozytorium chroni aplikację dziecka tylko wtedy, gdy jego strona ma inny origin: w wariancie A wystarczy strona projektu na twoim koncie, w wariancie B repozytorium poza organizacją aplikacji. W wariancie C (naszym) każda inna strona Pages tego konta dzieli origin z aplikacją dziecka, więc testuj przez tunel albo na innym koncie. |
| Żądania `Range` | `Range: bytes=0-99` na pliku MP3 zwraca `206 Partial Content` z `Content-Range` (zmierzone). | Niepotrzebne: dźwięk gra przez Web Audio, które pobiera cały plik, a offline pliki są w cache service workera. |

Nagłówki, których nie potrzebujemy:

- COOP/COEP włączają cross-origin isolation. Daje ona tylko `SharedArrayBuffer`, dokładniejsze `performance.now()` i `performance.measureUserAgentSpecificMemory()`. React, Web Audio, MediaRecorder, IndexedDB i Workbox działają bez niej. Jedyna pułapka to wielowątkowy `ffmpeg.wasm` w przeglądarce; ciszę w nagraniach przycinaj przez Web Audio.
- `Permissions-Policy`: mikrofon ma domyślną listę dozwolonych (allowlist) `self`, więc strona najwyższego poziomu woła `getUserMedia` bez nagłówka.
- `Service-Worker-Allowed`: potrzebny tylko dla zakresu szerszego niż katalog skryptu. `sw.js` leży w katalogu bazowym, a zakres to ta sama ścieżka.
- HSTS: GitHub Pages nie wysyła `Strict-Transport-Security` nawet z **Enforce HTTPS**, a `github.io` nie ma na liście HSTS preload w Chromium. Otwieraj i instaluj aplikację zawsze z adresu zaczynającego się od `https://`.

## 4. Kiedy Cloudflare miałby sens

Cloudflare przydaje się w trzech sytuacjach. Wybierz wtedy Workers z zasobami statycznymi (Worker, który tylko serwuje pliki), budowany przez Workers Builds albo wdrażany narzędziem `wrangler` z GitHub Actions. Nie zaczynaj od Cloudflare Pages: nadal działa, ale w kwietniu 2025 r. Cloudflare zapowiedział, że cały rozwój idzie w Workers, a dokumentacja Pages każe nowe strony statyczne zaczynać od Workers.

1. **Darmowe prywatne repozytorium.** Integracja Cloudflare z GitHubem obsługuje prywatne repozytoria bez płatnego planu. Plan darmowy: żądania do zasobów statycznych bez limitu i opłat, do 20 000 plików na wersję i 25 MiB na plik; Workers Builds: 3000 minut buildów miesięcznie, jeden build naraz, limit 20 minut. Alternatywa bez Cloudflare: GitHub Pro (Pages z prywatnego repozytorium; strona nadal jest publiczna). Dla nas Cloudflare to nowy adres (rozdział 2), a GitHub Pro nie.
2. **Prawdziwe nagłówki odpowiedzi.** Plik `_headers` (do 100 reguł, do 2000 znaków w linii) pozwala np. na CSP z `frame-ancestors` albo cache `immutable` dla `/assets/*`. Domyślne `Cache-Control: public, max-age=0, must-revalidate` jest trochę lepsze niż stałe 600 s GitHuba przy pierwszym wczytaniu po wdrożeniu, ale różnica jest mała.
3. **Wdrożenia podglądowe na osobnych originach.** Podgląd ma własny adres, więc własne dane. Wersję testową sprawdzisz na tablecie bez ruszania aplikacji dziecka.

Własny origin bez kupowania domeny daje też wariant B na GitHubie, więc to nie jest argument za Cloudflare.

Koszty tej drogi:

- Origin zależy od nazwy konta: `<worker>.<subdomena-konta>.workers.dev`. Zmiana subdomeny `workers.dev` w koncie zmienia adres każdego Workera, a więc origin.
- Własna domena w Workers wymaga strefy DNS w Cloudflare, czyli przeniesienia serwerów nazw. Workers nie obsługują domen spoza stref Cloudflare, a konfiguracja częściowa (CNAME) jest tylko w planach Business i Enterprise. Wyjątek: Cloudflare Pages przyjmuje subdomenę przez zewnętrzny `CNAME`.
- Na żądanie `Range` Workers odsyłają cały plik z kodem 200. Nam to nie przeszkadza (tabela w rozdziale 3).

Przeprowadzka z wariantu A: na Cloudflare Pages wystarczy zmienić `CNAME`, na Workers trzeba przenieść DNS do Cloudflare. Nowy host powinien mieć certyfikat, zanim przełączysz DNS, ale Cloudflare nie dokumentuje wystawiania go wcześniej dla domen z zewnętrznym DNS. (Przy przeprowadzce w drugą stronę, na GitHub, to niemożliwe: GitHub prosi o certyfikat dopiero po sprawdzeniu DNS.) Licz się więc z krótką przerwą z błędami TLS. Zainstalowana aplikacja ją przetrwa (nie uda się tylko sprawdzenie aktualizacji), ale pierwsza instalacja w tym czasie się nie uda.

**Nie stawiaj Cloudflare Access przed aplikacją.** Access (Zero Trust, w planie darmowym do 50 użytkowników) wymaga logowania, a sesja trwa od 15 minut do miesiąca (domyślnie 24 godziny). W zainstalowanej aplikacji offline psuje to trzy rzeczy:

- Przeglądarka pobiera manifest bez poświadczeń, więc chroniony manifest wymaga `crossorigin="use-credentials"` albo reguły Bypass.
- Skrypt service workera jest pobierany w trybie przekierowań `error`. Po wygaśnięciu sesji każde sprawdzenie aktualizacji dostaje przekierowanie do logowania i kończy się błędem. Aplikacja działa z cache, ale przestaje się aktualizować, dopóki ktoś się nie zaloguje. Zgłoszenie z 2026 r. (Gramps Web) opisuje pustą stronę i komunikat „No connection” po wygaśnięciu sesji.
- Logowanie odbywa się na domenie `cloudflareaccess.com`, więc aplikacja z ekranu początkowego iPada musiałaby opuścić swój origin. Cloudflare nie opisuje, jak to działa (niesprawdzone).

Na serwerze nie ma czego chronić: są tam tylko publiczny kod i pliki TTS, a wszystkie dane osobowe zostają na tablecie.

**Netlify i Vercel: możliwe, bez przewagi.** Netlify Free (plany kredytowe dla nowych kont od września 2025 r.) ma twardy limit 300 kredytów miesięcznie, a wdrożenie produkcyjne kosztuje 15 kredytów, czyli najwyżej ok. 20 wdrożeń; po wyczerpaniu kredytów wszystkie projekty konta stoją do następnego okresu rozliczeniowego. Vercel Hobby jest darmowy tylko do użytku osobistego i niekomercyjnego (100 GB transferu i 1 000 000 żądań CDN miesięcznie), a zespół po przekroczeniu limitów może zostać wstrzymany i nie wznowi się sam.

## 5. Sieć domowa po http — nie zadziała

[ANALIZA.md](../ANALIZA.md) dopuszcza hosting „lokalnie w sieci domowej”. Po zwykłym http to nie zadziała:

- Przeglądarka uznaje za bezpieczny kontekst (secure context) tylko originy `https`, `wss` i `file`, adresy `127.0.0.0/8` i `::1` oraz `localhost` i `*.localhost`. `http://192.168.x.x` do nich nie należy.
- Bez secure context nie ma service workera (czyli pracy offline), Storage API (`navigator.storage.persist()`, `estimate()`) ani `getUserMedia`, więc MediaRecorder nie dostanie dźwięku z mikrofonu.
- Chrome instaluje aplikację tylko z HTTPS. iPadOS 26 pozwala dodać dowolną stronę do ekranu początkowego jako aplikację, bez żadnych wymagań. Po http taka aplikacja nie działa jednak offline, nie nagrywa i nie ma trwałej pamięci.

Nie spełni więc kryteriów akceptacji z [SPEC.md](../SPEC.md) §13: pracy w trybie samolotowym (pkt 1) i nagrań rodzica (pkt 7). Hosting w domu wymagałby HTTPS z certyfikatem, któremu tablet ufa, a to ma sens tylko przy testach (rozdział 7). `npm run dev` nasłuchuje w sieci lokalnej i wystarczy do oglądania układu ekranów, ale zachowania PWA i mikrofonu nie oceniaj przez `http://192.168.x.x`.

## 6. Dane na iPadzie i Androidzie

- **Najpierw instalacja, potem nagrania.** Nagrywaj tylko w aplikacji uruchomionej z ikony. Na iPadzie aplikacja z ekranu początkowego ma pamięć oddzieloną od Safari (WebKit: „isolated entities without shared state with the browser”), więc nagrania z karty Safari nie pojawią się w aplikacji. Traktuj każdą ikonę jako osobną pamięć (Apple tego nie dokumentuje): utwórz jedną ikonę i nie usuwaj jej (MDN: usunięcie ikony usuwa aplikację; zakładaj, że dane przepadają). Zostaw włączony przełącznik otwierania jako aplikacji (w angielskim systemie „Open as Web App”); bez niego ikona jest zwykłą zakładką Safari.
- **Android:** zainstalowana aplikacja (WebAPK) używa pamięci profilu Chrome dla swojego originu, wspólnej z kartami Chrome. Wyczyszczenie danych witryny w Chrome kasuje też dane aplikacji.
- **Trwała pamięć:** aplikacja woła `navigator.storage.persist()` po dotknięciu ▶ na ekranie Start, a panel rodzica pokazuje wynik („Trwała pamięć: tak”). Safari przyznaje ją m.in. wtedy, gdy strona działa jako aplikacja z ekranu początkowego. Chrome decyduje sam, bez pytania, na podstawie zaangażowania i instalacji.
- **Miejsce:** od iOS 17 aplikacja z ekranu początkowego ma ten sam limit originu co Safari, do ok. 60% dysku.

Safari kasuje dane zapisane przez skrypty (IndexedDB, rejestracje service workera, cache) stron, z którymi przez ostatnie 7 dni używania Safari nie było interakcji. Nie dotyczy to aplikacji z ekranu początkowego, o ile ikona otwiera ją jako aplikację. WebKit napisał w 2020 r.:

> Web applications added to the home screen are not part of Safari and thus have their own counter of days of use ... We do not expect the first-party in such a web application to have its website data deleted.

Obecna strona WebKit o Tracking Prevention zastępuje ten opis. Nie ma już osobnego licznika dni: własna domena (first-party) aplikacji z ekranu początkowego jest całkowicie wyłączona z 7-dniowego limitu. Ikona z wyłączonym przełącznikiem „Open as Web App” to zwykła zakładka: otwiera kartę Safari, a dane kart Safari nadal podlegają temu limitowi.

**Rób regularne kopie.** Eksport do pliku JSON to jedyna kopia zapasowa i jedyna droga przeniesienia danych, więc musi domyślnie zawierać nagrania (SPEC §8 przewiduje je tylko jako opcję). Na iPadzie eksportuj w zainstalowanej aplikacji. Eksport i import są w panelu rodzica, w zakładce „Kopia zapasowa” (od Etapu 3, nagrania domyślnie w kopii).

## 7. Testowanie na prawdziwym tablecie przed wdrożeniem

Testuj zawsze w secure context i na innym originie niż produkcja. Wtedy test nie dotknie aplikacji dziecka.

**Android: przekierowanie portu przez USB.** Zbuduj i uruchom podgląd produkcyjnego buildu:

```bash
npm run build && npm run preview   # http://localhost:4173
```

Podłącz tablet kablem USB i w Chrome DevTools na komputerze przekieruj port `4173` na `localhost:4173` (port forwarding). Tablet otwiera `http://localhost:4173`, a `localhost` to secure context. Bez kabla zadziała flaga `chrome://flags/#unsafely-treat-insecure-origin-as-secure` na tablecie: oznacza wskazany adres `http://` z sieci lokalnej jako bezpieczny, tylko do testów.

**iPad: tymczasowy tunel HTTPS.**

```bash
npm run build && npm run preview
cloudflared tunnel --url http://localhost:4173   # w drugim terminalu
```

Polecenie wymaga programu `cloudflared` od Cloudflare (instalację opisuje strona szybkich tuneli, rozdział 9). Forma `npx cloudflared` uruchamia nieoficjalny, nieprzypięty pakiet npm (nie od Cloudflare), który pobiera ten program.

Tunel wypisze adres `https://….trycloudflare.com` z publicznym certyfikatem; konto Cloudflare nie jest potrzebne. `vite.config.ts` wpuszcza ten host przez `preview.allowedHosts`. Domyślnie Vite przyjmuje tylko `localhost`, domeny `.localhost` i adresy IP, więc każdy inny host testowy też tam dopisz.

- Adres jest publiczny dla każdego, kto go zna. Nie udostępniaj go i zamknij tunel po teście.
- Każde uruchomienie daje nowy adres, czyli nowy origin. Instalujesz od nowa, a dane testowe są oddzielone od aplikacji dziecka. Testowe ikony usuń po teście. Mają tę samą nazwę i obrazek co aplikacja dziecka, a panel rodzica nie pokazuje adresu, więc przed usunięciem uruchom ikonę i otwórz panel rodzica: build z komputera ma w wierszu „Wersja aplikacji” oznaczenie `local` zamiast skróconego hasha commita.
- Cloudflare opisuje szybkie tunele jako narzędzie do testów: bez gwarancji dostępności, do 200 jednoczesnych żądań, bez SSE.

**Stały adres testowy** (gdy chcesz testować jedną instalację dłużej):

- Tailscale Serve daje stały adres `https://<maszyna>.<tailnet>.ts.net` z certyfikatem Let's Encrypt, dostępny tylko z urządzeń w twojej sieci Tailscale, więc na tablecie musi działać aplikacja Tailscale. Wymaga włączenia certyfikatów HTTPS i MagicDNS, a nazwy maszyn trafiają do publicznych logów Certificate Transparency. Nie myl go z Tailscale Funnel, który wystawia serwer publicznie.
- mkcert: zainstaluj `rootCA.pem` na iPadzie jako profil, potem włącz pełne zaufanie w Settings > General > About > Certificate Trust Settings („Enable full trust for root certificates”; nazwy z angielskiej wersji systemu). To tylko strona tabletu: serwer na komputerze musi jeszcze podawać aplikację po HTTPS z certyfikatem wystawionym przez mkcert, a `vite preview` w obecnej konfiguracji działa po http. Tego kroku tu nie opisujemy. Dla Androida README mkcert opisuje tylko deweloperskie buildy aplikacji, więc tam zostań przy przekierowaniu portu.
- Z własną domeną: wyzwanie DNS-01 w Let's Encrypt pozwala uzyskać certyfikat dla hosta niedostępnego z internetu.

**Nie klikaj przez ostrzeżenie o certyfikacie.** Chrome nie rejestruje service workera, gdy pobranie skryptu kończy się błędem certyfikatu („An SSL certificate error occurred when fetching the script”), a FAQ Chromium podaje tylko flagi wiersza poleceń dla wersji desktopowej. Dla iPada nie znaleźliśmy dokumentacji Apple ani WebKit, że po zaakceptowaniu ostrzeżenia service worker się zarejestruje (niesprawdzone).

## 8. Wdrożenie krok po kroku

Kroki 1–5 są zrobione, a kolejne wersje publikuje każdy push do `main`. Opis zostaje na wypadek zakładania strony od nowa: użyj wtedy tego samego konta i dokładnie tej samej nazwy repozytorium, a adres i aplikacja na tablecie zostaną te same.

1. Wybierz adres (rozdział 2). W wariancie B najpierw załóż organizację, a repozytorium nazwij `<org>.github.io`.
2. Zanim cokolwiek wypchniesz, przejrzyj całą historię `main`, nie tylko bieżące pliki: publiczne repozytorium pokazuje każdy commit. Szukaj m.in. imion i ścieżek z nazwą użytkownika, np. `git log -p main | grep -n -i -e '<imię>' -e '/Users/'`. Znalezione dane usuń (w starszych commitach wymaga to przepisania historii) albo świadomie je zostaw. Dopiero potem utwórz publiczne repozytorium i wypchnij `main`.
3. Od razu po pushu ustaw w repozytorium Settings → Pages → Source: **GitHub Actions**. GitHub wymaga włączenia tego źródła, zanim workflow będzie mógł wdrażać. Jeśli zadanie `deploy` w przebiegu uruchomionym pushem z kroku 2 zakończyło się błędem, uruchom workflow ręcznie jeszcze raz (wyzwalacz `workflow_dispatch`, krok 4). Do kroku 5 przejdź dopiero, gdy zadanie `deploy` zakończy się sukcesem (zakładka Actions).
4. Workflow `.github/workflows/deploy.yml` (w repozytorium od Etapu 1) rusza przy każdym pushu do `main`; ma też wyzwalacz `workflow_dispatch` do ręcznego uruchomienia.
   - Zadanie `test`: `npm ci`, lint, sprawdzenie typów, testy jednostkowe i testy e2e Playwright (Chromium i WebKit). Uruchamia się też dla pull requestów.
   - Zadanie `deploy` (tylko `main`, po udanych testach): `actions/configure-pages@v6` podaje ścieżkę bazową (`base_path` → `BASE_PATH`), potem `npm run build`, kontrola rozmiaru paczki, `actions/upload-pages-artifact@v5` (katalog `dist`) i `actions/deploy-pages@v5`. Uprawnienia `pages: write` i `id-token: write`, środowisko `github-pages`.
   - Te wersje akcji działają na Node 24 (GitHub usunął Node 20 z runnerów). Strona GitHuba „Using custom workflows” nadal pokazuje starsze (`configure-pages@v5`, `upload-pages-artifact@v4`, `deploy-pages@v4`); nie cofaj do nich.
   - Przy wdrożeniu z Actions Jekyll się nie uruchamia, więc plik `.nojekyll` nie jest potrzebny. Standardowe runnery są darmowe dla publicznych repozytoriów.
5. Po pierwszym wdrożeniu sprawdź odpowiedzi. `<adres>` to `<org>.github.io` w wariancie B, a w wariantach A i C `<użytkownik>.github.io/<repo>` (w wariancie A własną domenę ustawisz dopiero w kroku 6):

   ```bash
   curl -sI https://<adres>/sw.js
   curl -sI https://<adres>/manifest.webmanifest
   curl -sI http://<adres>/
   ```

   Oczekuj statusu `200`, typów `application/javascript; charset=utf-8` dla `sw.js` i `application/manifest+json; charset=utf-8` dla manifestu oraz `cache-control: max-age=600` (tak odpowiada nasza strona). Trzecie polecenie powinno dać `301` na `https://`, gdy **Enforce HTTPS** jest włączone. Jeśli tuż po wdrożeniu dostajesz `404`, odczekaj do 10 minut.
6. Wariant A: wykonaj kroki z rozdziału 2 (z ponownym wdrożeniem, bo ścieżka bazowa zmienia się z `/<repo>/` na `/`) i powtórz `curl` na nowym adresie.
7. Zainstaluj aplikację na tablecie z docelowego adresu — kroki i lista kontrolna Etapu 1 są w [README.md](../README.md). Po instalacji otwórz aplikację z ikony raz przy włączonym internecie i poczekaj, aż panel rodzica (zakładka „O aplikacji”) pokaże „Działanie offline: gotowe” (za pierwszym razem ok. minuty). Dopiero potem zamknij ją, włącz tryb samolotowy i otwórz z ikony.

Nigdy nie zmieniaj nazwy `sw.js`. Zainstalowana aplikacja sprawdza aktualizacje pod adresem, pod którym zarejestrowano service workera, a jej stary kod z cache rejestruje ten sam adres. Po zmianie nazwy każde sprawdzenie kończyłoby się błędem 404, a aplikacja zostałaby na starej wersji, jak po przekierowaniu (rozdział 2).

## 9. Źródła

**GitHub Pages**

- Czym jest GitHub Pages (rodzaje stron, adresy, logowanie IP): https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- Tworzenie strony (publiczne repozytorium na GitHub Free, typy MIME): https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- Limity i warunki użycia: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- HTTPS i Enforce HTTPS: https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
- Wdrożenie z Actions (dokumentacja, wydania akcji, koniec Node 20 na runnerach): https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages, https://github.com/actions/configure-pages/releases, https://github.com/actions/upload-pages-artifact/releases, https://github.com/actions/deploy-pages/releases, https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/
- Własna strona 404: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site
- Własne domeny (domena strony użytkownika, przejęcie domeny): https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages
- Konfiguracja domeny (`CNAME`, certyfikat): https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- Weryfikacja domeny: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages
- Plany GitHub: https://docs.github.com/en/get-started/learning-about-github/githubs-plans
- Brak własnych nagłówków i COOP/COEP (dyskusje): https://github.com/orgs/community/discussions/54257, https://github.com/orgs/community/discussions/13309
- Strony mierzone `curl`: https://mdn.github.io/pwa-examples/js13kpwa/sw.js, https://mdn.github.io/pwa-examples/js13kpwa/js13kpwa.webmanifest, https://mdn.github.io/webaudio-examples/audio-basics/outfoxing.mp3, https://github.github.io/choosealicense.com/

**Cloudflare**

- Pages a Workers (blog z kwietnia 2025, dokumentacja Pages): https://blog.cloudflare.com/full-stack-development-on-cloudflare-workers/, https://developers.cloudflare.com/pages/
- Integracja z GitHubem (prywatne repozytoria, Workers Builds): https://developers.cloudflare.com/pages/get-started/git-integration/
- Zasoby statyczne Workers (koszty, limity, `Range`): https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Limity Workers i Workers Builds: https://developers.cloudflare.com/workers/platform/limits/, https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/
- Plik `_headers`: https://developers.cloudflare.com/workers/static-assets/headers/
- Adresy `workers.dev` i wdrożenia podglądowe: https://developers.cloudflare.com/workers/configuration/routing/workers-dev/, https://developers.cloudflare.com/pages/configuration/preview-deployments/
- Własne domeny (Workers, Pages, konfiguracja częściowa): https://developers.cloudflare.com/workers/configuration/routing/custom-domains/, https://developers.cloudflare.com/pages/configuration/custom-domains/, https://developers.cloudflare.com/dns/zone-setups/partial-setup/
- Przejście z Pages na Workers (tabela funkcji): https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- Access (sesje, reguły, plan darmowy): https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/, https://developers.cloudflare.com/cloudflare-one/access-controls/policies/, https://developers.cloudflare.com/changelog/post/2026-11-25-activate-pay-as-you-go-cli-mcp/
- Zgłoszenie Gramps Web (Access a aplikacja z cache service workera): https://gramps.discourse.group/t/cannot-access-gramps-web-once-cloudflare-access-session-expires/9386
- Szybkie tunele: https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/

**Przeglądarki i WebKit**

- Izolacja aplikacji z ekranu początkowego od Safari: https://bugs.webkit.org/show_bug.cgi?id=181849
- 7 dni i aplikacje z ekranu początkowego: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/, https://webkit.org/tracking-prevention/
- `persist()` i limity miejsca w WebKit: https://webkit.org/blog/14403/updates-to-storage-policy/
- Dowolna strona jako aplikacja w iPadOS 26: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
- Kilka PWA na jednym originie: https://web.dev/articles/building-multiple-pwas-on-the-same-domain
- WebAPK i pamięć Chrome: https://web.dev/articles/webapks
- Kryteria instalacji w Chrome: https://web.dev/articles/install-criteria
- Manifest pobierany bez poświadczeń: https://web.dev/articles/add-manifest
- Trwała pamięć w Chrome: https://web.dev/articles/persistent-storage
- Niebezpieczne originy i flaga testowa: https://www.chromium.org/Home/chromium-security/deprecating-powerful-features-on-insecure-origins/
- Service worker a błąd certyfikatu: https://github.com/w3c/ServiceWorker/issues/1159, https://www.chromium.org/blink/serviceworker/service-worker-faq/
- Lista HSTS preload w Chromium: https://chromium.googlesource.com/chromium/src/+/main/net/http/transport_security_state_static.json
- Przekierowanie portu w Chrome DevTools: https://developer.chrome.com/docs/devtools/remote-debugging/local-server
- Zaufanie do certyfikatów na iPadzie: https://support.apple.com/en-us/102390

**MDN i specyfikacje**

- Specyfikacja Service Workers (granica originu, tryb przekierowań `error`, nieudane sprawdzenie aktualizacji): https://w3c.github.io/ServiceWorker/
- Limity pamięci per origin: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts, https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts/features_restricted_to_secure_contexts
- `updateViaCache`: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/updateViaCache
- CSP w `<meta>` i `frame-ancestors`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy, https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors
- Zbędne nagłówki (`Permissions-Policy: microphone`, `Service-Worker-Allowed`, cross-origin isolation): https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy/microphone, https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register, https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated
- Usunięcie ikony usuwa aplikację: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing

**Inni dostawcy i narzędzia**

- Netlify (plany kredytowe): https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/, https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/
- Vercel Hobby: https://vercel.com/docs/plans/hobby, https://vercel.com/legal/terms, https://vercel.com/docs/limits/fair-use-guidelines
- Tailscale Serve, HTTPS, Funnel: https://tailscale.com/kb/1312/serve, https://tailscale.com/kb/1153/enabling-https, https://tailscale.com/kb/1223/funnel
- mkcert na urządzeniach mobilnych: https://github.com/FiloSottile/mkcert#mobile-devices
- Let's Encrypt, wyzwanie DNS-01: https://letsencrypt.org/docs/challenge-types/
- Vite `allowedHosts`: https://vite.dev/config/server-options#server-allowedhosts
- Workbox (`cache: 'reload'`) i opcje vite-plugin-pwa: https://github.com/GoogleChrome/workbox/blob/v7.4.1/packages/workbox-precaching/src/PrecacheController.ts, https://github.com/vite-pwa/vite-plugin-pwa/blob/main/src/options.ts
