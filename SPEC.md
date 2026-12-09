# SPEC: „Czytam z Sówką” – PWA do nauki czytania dla 5-latka

> Specyfikacja do zaimplementowania przez Claude Code w pustym repozytorium.
> Uzasadnienie dydaktyczne jest w `ANALIZA.md`. Ten plik mówi **co** zbudować i **w jakiej kolejności**.
> Nazwa robocza i maskotka (sówka „Sówka”) są do zmiany w jednym pliku konfiguracyjnym.

## 0. Założenia (do potwierdzenia przez Radka)

| # | Założenie | Skutek, jeśli inaczej |
|---|---|---|
| Z1 | Język nauki: polski | – |
| Z2 | Jedno dziecko, użytek domowy, nie produkt komercyjny | Brak kont, backendu, RODO-formalności |
| Z3 | Tablet nieznany → **PWA** działająca na iPadzie (Safari) i Androidzie (Chrome) | Przy wyłącznie Androidzie można później opakować w Capacitor |
| Z4 | Dziecko zna co najwyżej kilka liter | Rodzic może w panelu oznaczyć litery jako już znane |
| Z5 | Wielkie litery drukowane na start, przełącznik na małe | – |
| Z6 | Głoski nagrywa rodzic w aplikacji; słowa i polecenia z wygenerowanych plików TTS | Zob. sekcja 7 |

## 1. Cel i zakres

**Cel:** codzienna 5–10-minutowa sesja, która prowadzi dziecko od głosek, przez sylaby, do czytania prostych słów i zdań, z dźwiękiem i wybieraniem literek.

**W zakresie (MVP):**
- Sesja dzienna złożona automatycznie z 3–4 ćwiczeń (sekcja 5).
- 6 typów ćwiczeń (sekcja 4).
- Program nauczania: etapy 0–5 z sekcji 6 (samogłoski → słowa 2-sylabowe).
- Postęp i powtórki (sekcja 5.3), mapa przygody, album naklejek.
- Panel rodzica za bramką: postęp, ustawienia, nagrywanie głosek.
- Działanie offline, instalacja jako PWA.

**Poza zakresem MVP (etapy późniejsze):** etapy 6–8 programu (znaki diakrytyczne, dwuznaki, zdania), rysowanie liter palcem, wiele profili dzieci, synchronizacja między urządzeniami, rozpoznawanie mowy dziecka.

**Nigdy:** reklamy, zakupy, linki zewnętrzne w części dla dziecka, rankingi, limity czasu na odpowiedź, „życia”, kary za błędy, zbieranie danych poza urządzeniem.

## 2. Stos technologiczny

| Warstwa | Wybór | Uzasadnienie |
|---|---|---|
| Build | **Vite** + **TypeScript** (strict) | Szybki, prosty, standard |
| UI | **React 19** | Claude Code zna dobrze, łatwe komponenty ekranów |
| Style | **CSS Modules** lub Tailwind (do wyboru przez implementującego, jedno konsekwentnie) | Bez ciężkich bibliotek UI |
| Animacje | **Framer Motion** (`motion`) | Proste, płynne animacje nagród i „zjeżdżalni” |
| Przeciąganie | **@dnd-kit/core** (obsługa dotyku) | Działa na iPadzie |
| Audio | **Howler.js** (albo własny wrapper na Web Audio API) | Preload, sprite’y, obejście blokady autoplay na iOS |
| Nagrywanie | **MediaRecorder API** (Safari ≥ 14.5, Chrome) | Nagrania rodzica, zapis jako Blob |
| Dane lokalne | **IndexedDB** przez **idb-keyval** lub **Dexie** | Postęp, log odpowiedzi, nagrania audio |
| Stan | React context + `useReducer` (bez Reduxa) | Mała aplikacja |
| PWA | **vite-plugin-pwa** (Workbox), precache wszystkich zasobów | Offline, „Dodaj do ekranu głównego” |
| Obrazki | **OpenMoji** (SVG, licencja CC BY-SA 4.0) dołączone lokalnie | Spójny styl, darmowe, offline; atrybucja w „O aplikacji” |
| Font | **Andika** lub **Lexend** (self-hosted, z polskimi znakami) | Czytelne kształty liter dla początkujących |
| Testy | **Vitest** (logika, walidacja treści), **Playwright** (smoke na viewport tabletu) | |
| Hosting | statyczny: GitHub Pages / Netlify / Cloudflare Pages (HTTPS wymagany dla PWA i mikrofonu) | Zero kosztów |

Bez backendu. Wszystkie dane zostają na tablecie.

## 3. Ekrany i nawigacja

```
Start ──► Mapa przygody ──► Sesja (ćwiczenia 1..N) ──► Nagroda ──► Do jutra
  │                                                     
  └──(bramka rodzica)──► Panel rodzica: Postęp | Nagrania | Ustawienia | O aplikacji
```

### 3.1 Start
- Pełny ekran, duży przycisk „▶” z maskotką. **Pierwsze dotknięcie odblokowuje audio** (wymóg iOS) i włącza pełny ekran, jeśli dostępny.
- Maskotka mówi: „Cześć, {imię}! Poczytamy?”.
- Jeśli dzisiejsza sesja jest już zakończona: maskotka mówi „Dziś już ćwiczyliśmy, wróć jutro!” i pokazuje album naklejek (tylko do oglądania). Rodzic może odblokować dodatkową sesję w panelu.
- Mała ikona kłódki w rogu → bramka rodzica.

### 3.2 Mapa przygody
- Ścieżka z „wyspami”, każda wyspa = litera lub grupa (etap). Opanowane: kolorowe z naklejką; bieżąca: pulsuje; przyszłe: wyszarzone z „?”.
- Dziecko dotyka tylko „▶ Graj”, wyspy są informacyjne (nie wybiera samo poziomu w MVP).
- Ekran trwa max kilka sekund, można go pominąć ustawieniem.

### 3.3 Ekran ćwiczenia (wspólny układ)
- Góra: pasek postępu sesji jako kropki/gwiazdki (nie liczby), przycisk 🔊 „powtórz polecenie” zawsze w lewym górnym rogu.
- Środek: zadanie.
- Maskotka w rogu reaguje na odpowiedzi.
- Brak przycisku „wstecz” dla dziecka. Wyjście tylko przez bramkę rodzica.

### 3.4 Nagroda
- Animacja: maskotka wręcza naklejkę, naklejka „wlatuje” do albumu.
- Przy opanowaniu nowej litery: specjalna naklejka z tą literą + komunikat „Znasz już literkę M!”.
- Potem „Do jutra!” i powrót do ekranu startu.

### 3.5 Panel rodzica (za bramką)
- **Bramka:** przytrzymanie przycisku 3 s + proste zadanie typu „dotknij liczby 7” z liczbami zapisanymi słownie (5-latek nie przeczyta). Bez systemowych promptów.
- **Postęp:** tabela liter/sylab: stan (nowa / w nauce / opanowana), % poprawnych z ostatnich 10 prób, najczęstsze pomyłki (np. „myli B z D 4×”), kalendarz sesji (dni z sesją).
- **Nagrania:** lista elementów do nagrania (sekcja 7.2) z przyciskami ●Nagraj / ▶Odsłuchaj / 🗑Usuń, wskaźnik ile nagrano. Nagrywanie: odliczanie 3-2-1, auto-stop po 2 s ciszy lub 3 s max, przycięcie ciszy na początku i końcu.
- **Ustawienia:** imię dziecka; długość sesji (krótka ~5 min / normalna ~8 min); wielkie/małe/obie litery; litery już znane (zaznaczenie); głośność; włącz/wyłącz mapę; „pozwól na dodatkową sesję dziś”; reset postępu (z potwierdzeniem); eksport/import postępu do pliku JSON (kopia zapasowa).
- **O aplikacji:** atrybucje (OpenMoji, font, efekty dźwiękowe), wskazówka o Dostępie nadzorowanym (iPad) / Przypinaniu ekranu (Android).

## 4. Typy ćwiczeń

Wspólne zasady dla wszystkich:
- Polecenie zawsze mówione automatycznie po wejściu na ekran; tekst polecenia nie jest pokazywany dziecku.
- 2–4 opcje (liczba rośnie z opanowaniem: 2 przy nowym elemencie, 3–4 przy powtórkach).
- Dystraktory dobierane z już poznanych elementów, preferując te, które dziecko myli (z logu), ale **nigdy dwóch nowych naraz**.
- **Poprawnie:** dźwięk sukcesu + nagranie elementu + krótka pochwała (losowa z puli), animacja maskotki, przejście dalej po ~1,2 s.
- **Błąd 1:** łagodny dźwięk, wybrany kafelek lekko się trzęsie i znika/szarzeje, polecenie i dźwięk elementu odtwarzane ponownie.
- **Błąd 2:** poprawny kafelek delikatnie pulsuje, dziecko musi go dotknąć, słyszy element. Próba liczona jako błędna.
- **Bezczynność 8 s:** powtórzenie polecenia; po 3 powtórzeniach podświetlenie poprawnej odpowiedzi.
- Każda odpowiedź zapisywana w logu (sekcja 8).

| ID | Nazwa | Polecenie (audio) | Interakcja | Etapy |
|---|---|---|---|---|
| `E0_FIRST_SOUND_PIC` | Co słyszysz na początku? | „Posłuchaj: KOT. Na jaką głoskę zaczyna się KOT?” + dwie/trzy głoski do wyboru jako przyciski z ikoną głośnika (bez liter) | tap; dźwięk przy dotknięciu, potwierdzenie przyciskiem ✓ | 0 |
| `E1_INTRO_LETTER` | Poznaj literkę | „To jest literka M. Mmm jak miś.” | duża litera + obrazek; dziecko dotyka litery 3× (za każdym razem słyszy głoskę); bez oceniania | 1+ (tylko przy nowej literze) |
| `E2_FIND_LETTER` | Znajdź literkę | „Gdzie jest mmm?” | tap na kafelek z literą | 1+ |
| `E3_FIRST_LETTER` | Pierwsza literka | „To jest LIS. Na jaką literkę zaczyna się LIS?” | obrazek + słowo audio, tap na literę | 2+ |
| `E4_BLEND` | Zjeżdżalnia | „Połącz literki!” | dwie litery (spółgłoska + samogłoska); dziecko przeciąga spółgłoskę do samogłoski (lub tapuje strzałkę); animacja zjeżdżania, audio głoska–głoska–sylaba („mmm… aaa… MA”); potem pytanie „Gdzie jest MA?” z 2–3 sylabami | 2+ |
| `E5_FIND_SYLLABLE` | Znajdź sylabę | „Gdzie jest LO?” | tap na kafelek z sylabą | 3+ |
| `E6_BUILD_WORD` | Ułóż słowo | „To są LODY. Ułóż słowo LODY.” | obrazek, puste sloty, 2–3 sylaby do przeciągnięcia (jedna nadmiarowa przy wyższym poziomie); przy upuszczeniu sylaba jest odczytywana; po ułożeniu całe słowo odczytane | 3+ |
| `E7_READ_MATCH` | Przeczytaj i dopasuj | „Przeczytaj i pokaż obrazek.” | napis słowa **bez audio słowa**; 3 obrazki; po poprawnym wyborze słowo jest odczytane jako nagroda; dostępny przycisk „podpowiedź” odczytujący sylaby po kolei (użycie podpowiedzi = próba zaliczona połowicznie) | 4+ |

Animacje krótkie (≤ 600 ms), respektują `prefers-reduced-motion`.

## 5. Sesja dzienna i powtórki

### 5.1 Struktura sesji
1. Powitanie maskotki (≤ 5 s).
2. Rozgrzewka: 3–4 szybkie zadania z elementów opanowanych (sukces na start).
3. **Nowy element** (max 1 na sesję): `E1_INTRO_LETTER` lub pierwsze `E4_BLEND` z nową sylabą, a potem 3–5 zadań z nim przeplatanych powtórkami.
4. Powtórki: elementy „w nauce” i „do powtórki” wg algorytmu 5.3, różne typy ćwiczeń.
5. Zakończenie zawsze łatwym zadaniem, potem nagroda.

Długość: „krótka” = 12 zadań, „normalna” = 20 zadań, oraz twardy limit czasu 6 / 10 min (po przekroczeniu bieżące zadanie się kończy i przechodzimy do nagrody). Typ ćwiczenia nie powtarza się więcej niż 3× z rzędu.

### 5.2 Wprowadzanie nowego elementu
Nowa litera/grupa jest odblokowana, gdy **wszystkie** elementy bieżącego etapu, które już wprowadzono, mają stan `mastered` albo co najmniej `learning` z dokładnością ≥ 80% w ostatnich 10 próbach. Jeśli dziecko ma słaby dzień (< 60% poprawnych w bieżącej sesji), nowy element nie jest wprowadzany.

### 5.3 Algorytm powtórek (pudełka Leitnera, uproszczone)
Każdy element (litera, sylaba, słowo) ma `box` 0–5 i `dueDate`.
- Poprawnie bez podpowiedzi: `box += 1`; błędnie: `box = max(0, box - 2)`.
- Odstęp do następnej powtórki wg pudełka: 0 → ta sama sesja, 1 → 1 dzień, 2 → 2 dni, 3 → 4 dni, 4 → 7 dni, 5 → 14 dni.
- Stan: `new` (nie wprowadzony), `learning` (box 0–2), `mastered` (box ≥ 3 i poprawne odpowiedzi w co najmniej 2 różnych dniach).
- Wybór do sesji: najpierw elementy z `dueDate <= dziś` posortowane rosnąco po `box`, potem elementy z najczęstszymi pomyłkami, dopełnienie losowe z opanowanych.
- Pary pomyłek (np. B↔D) zapisywane i używane jako dystraktory, ale tylko w powtórkach, nie przy nowym elemencie.

Logika sesji i Leitnera ma być czystymi funkcjami w `src/engine/` z testami Vitest (deterministyczne, z wstrzykiwanym RNG i datą).

## 6. Program nauczania (treści)

Treści w `src/content/curriculum.ts` (lub JSON) jako dane, nie w komponentach. Każde słowo ma: `text`, `syllables`, `image` (id OpenMoji), `audio` (klucz), `stage`.

**Reguła walidacji (test Vitest, obowiązkowy):** każde słowo w etapie N składa się wyłącznie z liter wprowadzonych w etapach ≤ N, a jego sylaby są w liście sylab etapu ≤ N. Test ma wypisać naruszenia.

| Etap | Nowe litery | Przykładowe sylaby | Przykładowe słowa (z obrazkiem) |
|---|---|---|---|
| 0 | – (słuch fonemowy) | – | KOT, LIS, MIŚ, SOK, DOM (tylko audio + obrazek, bez napisu) |
| 1 | A, O, U, I, E, Y | – | obrazki do samogłosek: A–auto 🚗, O–oko 👁️, U–ucho 👂, I–igła, E–ekran; Y tylko jako głoska (nie zaczyna słów) |
| 2 | M, L | MA MO MU MI ME MY, LA LO LU LI LE | MAMA 👩, LALA 🪆 |
| 2b | T, P | TA TO TU TY, PA PO PU | TATA 👨, LATO ☀️, MAPA 🗺️, LAMA 🦙, PUMA 🐆, MOTYLE 🦋 |
| 3 | D, W | DA DO DY, WA WO WI | WODA 💧, LODY 🍦 |
| 3b | K, S | KA KO KU KI, SA SO SU SY | SOWA 🦉, OKO 👁️, KAWA ☕, KOTY 🐱, LISY 🦊 |
| 4 | B, N, R | BA BU BY, NA NO NU NY, RA RO RY | BUTY 👟, RYBA 🐟, NUTA 🎵, KURA 🐔, BANANY 🍌, KORONA 👑, ROWERY 🚲 |
| 5 | G, Z, J, C, H, F + sylaby zamknięte | GA GI, ZU, JA JO, FO… | KOT 🐱, DOM 🏠, NOS 👃, LAS 🌲, SOK 🧃, LIS 🦊, ZUPA 🍲, JAJO 🥚, NOGA 🦵, KOZA 🐐, FOKA 🦭, GITARA 🎸, BANAN 🍌, ROWER 🚲 |
| 6 (po MVP) | Ł, Ó, Ą, Ę, Ś, Ć, Ź, Ż, Ń | ŁA, ŻA, ŻU… | ŁAPA, ŻABA 🐸, RÓŻA 🌹, MIŚ 🧸, KOŃ 🐴 |
| 7 (po MVP) | SZ, CZ, RZ, CH, DZ, DŹ, DŻ; SI, CI, ZI, NI | SZA, CZA… | SZAFA, CZAPKA 🧢, RZEKA, MUCHA 🪰, DZWON 🔔 |
| 8 (po MVP) | zdania | – | „TO JEST KOT.” „MAMA MA LODY.” |

Uwagi dla implementującego:
- Tabela to **szkic**. Claude Code ma rozbudować listę do ~60–100 słów na MVP, pilnując reguły walidacji (do etapu 4 tylko sylaby otwarte, np. KOTY tak, KOT dopiero w etapie 5) i dobierając słowa, dla których istnieje jednoznaczny obrazek OpenMoji. Słowa mają być rzeczownikami znanymi 5-latkowi.
- Litery wizualnie lub dźwiękowo podobne (B/D, P/B, M/N, U/Y przy małych literach) nie mogą być wprowadzane w tym samym etapie.
- Pole `personalWords` w ustawieniach: rodzic może dopisać słowa (np. imię dziecka); aplikacja dopuszcza je do ćwiczeń dopiero, gdy wszystkie ich litery są `mastered`, i prosi rodzica o nagranie.

## 7. Audio

### 7.1 Odtwarzanie
- Moduł `src/audio/` z API: `play(key): Promise<void>`, `playSequence(keys[], gapMs)`, `stopAll()`, `preload(keys[])`.
- Kolejność źródeł dla klucza: **nagranie rodzica (IndexedDB)** → **plik w `public/audio/`** → **Web Speech API `pl-PL`** (tylko dla słów i poleceń, nigdy dla pojedynczych głosek) → cisza + log ostrzeżenia w panelu rodzica („brak nagrania dla: sz”).
- Odblokowanie audio przy pierwszym dotyku (ekran Start); obsługa wznowienia kontekstu audio po powrocie aplikacji z tła.
- Nowy dźwięk przerywa poprzedni (brak nakładania się poleceń).
- Głośność efektów niższa niż głosu.

### 7.2 Nagrania rodzica
Lista do nagrania generowana z curriculum: wszystkie głoski etapów MVP, wszystkie sylaby etapów MVP, opcjonalnie słowa. Instrukcja na ekranie dla rodzica:
- głoski wymawiać **bez dodawania „y”**: „m” jako „mmm”, „p” krótko i bezdźwięcznie, nie „py”;
- samogłoski i spółgłoski „ciągłe” (m, l, s, w, z, f, r, n, j, h) przeciągać ok. 1 s;
- sylaby wymawiać wyraźnie, normalnym tempem.

Format nagrań: to, co daje MediaRecorder (`audio/mp4` na Safari, `audio/webm` na Chrome), zapis jako Blob w IndexedDB, klucz = id elementu.

### 7.3 Pliki generowane
- Skrypt `scripts/generate-audio.ts` (Node), który z curriculum i pliku `src/content/phrases.ts` (polecenia, pochwały: ~30–50 fraz) generuje MP3 do `public/audio/{words,phrases,syllables}/`.
- Silnik TTS konfigurowalny przez zmienną środowiskową: domyślnie **Piper** (darmowy, offline, polskie głosy np. `pl_PL-gosia-medium`) uruchamiany lokalnie; alternatywnie chmurowy TTS z kluczem API podanym w `.env` (nigdy nie commitowanym).
- Skrypt pomija istniejące pliki (`--force` nadpisuje), normalizuje głośność (ffmpeg loudnorm), przycina ciszę.
- Pliki wygenerowane są commitowane do repo (aplikacja nie potrzebuje TTS w czasie działania).
- Efekty dźwiękowe (sukces, błąd, naklejka, kliknięcie): pliki CC0 w `public/audio/sfx/`, atrybucje w `CREDITS.md`.

## 8. Model danych (IndexedDB)

```ts
type ItemKind = 'letter' | 'syllable' | 'word';
interface ItemProgress {
  id: string;            // np. 'letter:m', 'syl:ma', 'word:lody'
  kind: ItemKind;
  box: 0|1|2|3|4|5;
  dueDate: string;       // ISO date (YYYY-MM-DD), strefa lokalna
  state: 'new'|'learning'|'mastered';
  correctDays: string[]; // unikalne dni z poprawną odpowiedzią
  introducedAt?: string;
}
interface AttemptLog {
  ts: string; sessionId: string; exercise: ExerciseId;
  target: string; chosen: string; options: string[];
  correct: boolean; attemptNo: 1|2; hintUsed: boolean; responseMs: number;
}
interface SessionRecord {
  id: string; date: string; startedAt: string; endedAt?: string;
  tasks: number; correct: number; newItem?: string; sticker?: string;
}
interface Settings {
  childName: string; sessionLength: 'short'|'normal';
  letterCase: 'upper'|'lower'|'both'; knownLetters: string[];
  showMap: boolean; volume: number; extraSessionToday: boolean;
  personalWords: { text: string; syllables: string[] }[];
}
// recordings: key -> Blob
```

Wersjonowanie schematu (`schemaVersion`) i migracje od początku. Eksport/import całości do JSON (nagrania jako base64, opcjonalnie).

## 9. Wymagania niefunkcjonalne

- **Tablet, poziomo:** projekt pod 1024×768 i 1180×820 (iPad) oraz 1280×800 (Android); w pionie komunikat „obróć tablet”.
- Cele dotyku ≥ 96 px, odstępy ≥ 24 px; litera w ćwiczeniu ≥ 120 px wysokości.
- Wyłączone: zaznaczanie tekstu, menu kontekstowe, zoom gestem, „pull to refresh”, podwójne tapnięcie (CSS `touch-action`, `user-select: none`, meta viewport).
- Czas od dotknięcia do reakcji < 100 ms; zasoby bieżącego etapu wstępnie załadowane.
- Działa w pełni offline po pierwszym uruchomieniu; aktualizacja service workera tylko poza sesją (komunikat w panelu rodzica).
- Rozmiar paczki aplikacji (bez audio) < 500 KB gzip.
- Brak zewnętrznych żądań sieciowych w czasie działania (żadnej analityki, czcionek z CDN itp.).
- Kontrast tekstu ≥ 7:1 dla liter w ćwiczeniach.
- Wszystkie teksty UI w `src/content/strings.pl.ts`.

## 10. Struktura projektu

```
/
├─ CLAUDE.md                 # krótkie zasady projektu (patrz sekcja 12)
├─ ANALIZA.md, SPEC.md
├─ public/
│  ├─ audio/{words,syllables,phrases,sfx}/
│  ├─ images/openmoji/       # tylko używane SVG
│  └─ fonts/
├─ scripts/generate-audio.ts
├─ src/
│  ├─ app/                   # routing ekranów, layout, bramka rodzica
│  ├─ screens/               # Start, Map, Session, Reward, Parent/*
│  ├─ exercises/             # E0..E7, każdy jako komponent + generator zadań
│  ├─ engine/                # session builder, leitner, distractors (czyste funkcje)
│  ├─ content/               # curriculum.ts, phrases.ts, strings.pl.ts
│  ├─ audio/                 # player, recorder, źródła
│  ├─ storage/               # IndexedDB, migracje, export/import
│  └─ ui/                    # Mascot, Tile, ProgressDots, StickerAlbum
└─ tests/ (Vitest) + e2e/ (Playwright)
```

## 11. Etapy realizacji (dla Claude Code)

Każdy etap kończy się działającą aplikacją, zielonymi testami i commitem. Po każdym etapie zatrzymaj się i pokaż, jak to sprawdzić na tablecie.

**Etap 1. Szkielet**
- Vite + React + TS, ESLint/Prettier, Vitest, Playwright, vite-plugin-pwa, font, `CLAUDE.md`.
- Ekran Start z odblokowaniem audio, pełny ekran, blokada gestów, wymuszenie poziomu.
- Kryterium: aplikacja instaluje się na tablecie jako PWA i otwiera offline.

**Etap 2. Treści i silnik**
- `curriculum.ts` etapy 0–5, test walidacji rozkodowywalności.
- `engine/`: Leitner, wybór elementów, budowanie sesji, dystraktory; testy jednostkowe z ustalonym RNG/datą.
- Storage IndexedDB + migracje.
- Kryterium: `npm test` zielony; test symulujący 30 dni „dziecka” (losowe odpowiedzi z 85% skutecznością) pokazuje sensowny postęp etapów.

**Etap 3. Audio**
- Moduł odtwarzania z łańcuchem źródeł, skrypt `generate-audio`, nagrywarka w panelu rodzica.
- Kryterium: rodzic nagrywa głoskę „m” i słyszy ją w ćwiczeniu; brakujące nagrania listowane w panelu.

**Etap 4. Ćwiczenia E1, E2, E3 + przepływ sesji**
- Wspólny układ ekranu ćwiczenia, informacja zwrotna, bezczynność, log odpowiedzi.
- Sesja: powitanie → zadania → nagroda → „do jutra”, limit jednej sesji dziennie.

**Etap 5. Ćwiczenia E4, E5, E6, E7, E0**
- „Zjeżdżalnia” z animacją, przeciąganie sylab (dnd-kit, dotyk).

**Etap 6. Motywacja**
- Maskotka (proste SVG z kilkoma stanami: neutralna, radość, myśli, macha), album naklejek, mapa przygody.

**Etap 7. Panel rodzica**
- Bramka, postęp z pomyłkami, ustawienia, eksport/import, O aplikacji.

**Etap 8. Szlif i testy na tablecie**
- Playwright smoke: pełna sesja na viewport iPada; audyt Lighthouse PWA; test offline; test na prawdziwym tablecie z dzieckiem (checklista: czy rozumie polecenia bez pomocy, czy cele są wystarczająco duże, czy sesja nie jest za długa).

**Po MVP:** etapy 6–8 programu, rysowanie liter palcem, przełączenie na małe litery jako domyślne po etapie 5, raport tygodniowy dla rodzica.

## 12. Proponowany `CLAUDE.md` dla repozytorium

```md
# Czytam z Sówką
PWA do nauki czytania po polsku dla 5-latka. Specyfikacja: SPEC.md, uzasadnienie: ANALIZA.md.

Zasady:
- Dziecko nie czyta poleceń: każda instrukcja dla dziecka jest audio.
- Uczymy głosek, nie nazw liter. Nigdy nie używaj TTS do pojedynczych głosek.
- Słowa w ćwiczeniach tylko z liter już poznanych (test walidacji curriculum musi przechodzić).
- Brak kar, presji czasu, reklam, linków zewnętrznych, żądań sieciowych w runtime.
- Logika w src/engine to czyste funkcje z testami; RNG i data wstrzykiwane.
- Teksty UI tylko w src/content/strings.pl.ts.
- Przed commitem: npm run lint && npm test.
```

## 13. Kryteria akceptacji MVP

1. Na iPadzie i tablecie z Androidem aplikacja instaluje się jako PWA i działa w trybie samolotowym.
2. 5-latek bez pomocy dorosłego przechodzi całą sesję od Startu do naklejki.
3. Sesja trwa 5–10 minut i kończy się sama; druga sesja tego dnia wymaga odblokowania przez rodzica.
4. Żadne ćwiczenie nie pokazuje słowa zawierającego niepoznaną literę (test automatyczny).
5. Nowa litera pojawia się dopiero po spełnieniu warunku z 5.2; w jednej sesji max jeden nowy element.
6. Rodzic widzi w panelu stan każdej litery, procent poprawnych odpowiedzi i najczęstsze pomyłki.
7. Rodzic może nagrać wszystkie głoski i sylaby MVP, a aplikacja używa tych nagrań zamiast plików domyślnych.
8. Brak jakichkolwiek żądań sieciowych po instalacji (sprawdzone w DevTools).
