import { appConfig } from '../config/app.config';

/** Every UI text lives here (SPEC §9). The child never has to read: these are for parents and screen readers. */
export const strings = {
  start: {
    play: 'Zaczynamy!',
    /** Under the mascot after today's session (Start screen, SPEC §3.1). */
    doneForToday: 'Dziś już ćwiczyliśmy – do jutra!',
    /** No task could be built: recordings are missing (G9). For the parent. */
    needsParent: 'Brakuje nagrań – nagraj je w panelu rodzica (zakładka „Nagrania”).',
    /** The next step of the program waits for recordings; until then sessions only review. */
    recordings:
      'Do dalszej nauki brakuje nagrań – nagraj je w panelu rodzica (zakładka „Nagrania”).',
    /** The database does not answer or cannot store the session. For the parent. */
    failed:
      'Nie udało się odczytać albo zapisać postępu – uruchom aplikację ponownie. Szczegóły: „Baza danych” w panelu rodzica.',
  },
  session: {
    progress: 'Postęp sesji',
    repeat: 'Powtórz polecenie',
    hint: 'Podpowiedź',
    blend: 'Połącz',
    resume: 'Wróć do ćwiczeń',
  },
  map: {
    title: 'Mapa przygody',
    unknown: '?',
    /** Read by a screen reader only. */
    here: 'Tu jesteśmy',
    play: 'Graj',
  },
  album: {
    title: 'Album z naklejkami',
    letters: 'Naklejki z literkami',
    stickers: 'Naklejki za sesje',
    sticker: 'Naklejka',
    previous: 'Poprzednia strona',
    next: 'Następna strona',
    close: 'Wróć na początek',
  },
  reward: {
    sticker: 'Nowa naklejka',
    mastered: (glyph: string) => `Znasz już literkę ${glyph}`,
    untilTomorrow: 'Do jutra',
  },
  /** The second step of the parent gate (G31): not for the child, so nothing is spoken. */
  gate: {
    title: 'Panel rodzica',
    question: 'Dotknij wyniku:',
    /** A smaller and a bigger one: a child who can read them still cannot multiply. */
    factors: {
      3: 'trzy',
      4: 'cztery',
      5: 'pięć',
      6: 'sześć',
      7: 'siedem',
      8: 'osiem',
      9: 'dziewięć',
    },
    product: (a: string, b: string) => `${a} razy ${b}`,
    locked: (seconds: number) => `To nie ten wynik. Nowe pytanie za ${String(seconds)} s.`,
    close: 'Wróć na początek',
  },
  progress: {
    title: (name: string) => (name.trim() === '' ? 'Literki i sylaby' : `Postęp: ${name.trim()}`),
    summary: (mastered: number, learning: number, total: number) =>
      `Literki: opanowane ${String(mastered)} z ${String(total)}, w nauce ${String(learning)}.`,
    waiting: 'Nowe litery i sylaby czekają na Twoje nagrania (zakładka „Nagrania”).',
    complete:
      'Koniec przygody: wszystkie kroki programu są już wprowadzone. Kolejne sesje to powtórki.',
    letters: 'Literki',
    small: (met: number, total: number) => `Małe litery (${String(met)} z ${String(total)})`,
    syllables: (met: number, total: number) => `Sylaby (${String(met)} z ${String(total)})`,
    noSyllables: 'Sylab jeszcze nie było – pojawią się po samogłoskach.',
    columns: ['', 'Stan', 'Ostatnie próby', 'Mylone z'],
    states: { new: 'nowa', learning: 'w nauce', mastered: 'opanowana' },
    byParent: '(zaznaczona jako znana)',
    tries: (percent: number, correct: number, count: number) =>
      `${String(percent)}% (${String(correct)} z ${String(count)})`,
    confused: (text: string, count: number) => `${text} ${String(count)}×`,
    legend: (days: number) =>
      `Ostatnie próby: najwyżej 10 pierwszych odpowiedzi, bez podpowiedzi. Pomyłki z ostatnich ${String(days)} dni, w obie strony. Opanowana litera może po słabszym dniu wrócić do nauki – naklejka i wyspa na mapie zostają.`,
    calendarTitle: 'Dni z sesją',
    calendarSummary: (sessions: number, weeks: number) =>
      `Ukończone sesje z ostatnich ${String(weeks)} tygodni: ${String(sessions)}.`,
    typicalTime: (minutes: number) => `Sesja trwa zwykle ok. ${String(minutes)} min.`,
    calendarLegend: 'Zielony – sesja ukończona, pomarańczowy – przerwana.',
    weekdays: ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'],
    day: (sessions: number, left: boolean) => {
      if (sessions === 0) return left ? 'sesja przerwana' : 'bez sesji';
      const done = sessions === 1 ? 'sesja ukończona' : `ukończone sesje: ${String(sessions)}`;
      return left ? `${done}, następna przerwana` : done;
    },
    unavailable: 'Nie udało się odczytać postępu – sprawdź „Baza danych” w zakładce „O aplikacji”.',
    /** The weekly report (SPEC §11, "Po MVP"). */
    week: {
      tab: 'Tydzień',
      title: (range: string) => `Tydzień ${range}`,
      previous: 'Poprzedni tydzień',
      next: 'Następny tydzień',
      none: 'W tym tygodniu nie było ukończonej sesji.',
      before: (value: string) => ` (tydzień wcześniej: ${value})`,
      rows: {
        days: 'Dni z sesją',
        sessions: 'Ukończone sesje',
        right: 'Dobre odpowiedzi za pierwszym razem',
        introduced: 'Nowe',
        mastered: 'Opanowane',
        confused: 'Mylone',
        hard: 'Najtrudniejsze',
        next: 'Co dalej',
      },
      kinds: {
        letters: 'litery',
        small: 'małe litery',
        syllables: 'sylaby',
        words: 'słowa',
        sentences: 'zdania',
      },
      percent: (percent: number, count: number) => `${String(percent)}% z ${String(count)}`,
      shortPercent: (percent: number) => `${String(percent)}%`,
      pair: (a: string, b: string, count: number) => `„${a}” z „${b}” ${String(count)}×`,
      hard: (text: string, correct: number, count: number) =>
        `${text} (${String(correct)} z ${String(count)})`,
      nextLetter: (letter: string) =>
        `${letter.length === 1 ? 'nowa literka' : 'nowy dwuznak'} ${letter}`,
      nextSmall: (letters: string) => `nowe małe litery: ${letters}`,
      nextSyllables: (syllables: string) => `nowe sylaby: ${syllables}`,
      waitsFor: (conditions: readonly string[]) => ` – gdy dziecko ${conditions.join(' oraz ')}`,
      toSettle: (items: string) => `utrwali: ${items}`,
      toRead: (words: number) =>
        `przeczyta jeszcze ${String(words)} ${words === 1 ? 'słowo' : 'słowa'} z ostatnią nowością`,
      andMore: (count: number) => ` i jeszcze ${String(count)}`,
      tips: {
        confused: (a: string, b: string) =>
          `Zabawa bez tabletu: napisz na kartkach „${a}” i „${b}”, pomieszaj je i szukajcie razem „${a}”.`,
        look: (text: string) =>
          `Zabawa bez tabletu: poszukajcie razem „${text}” w książce albo na szyldach.`,
        draw: (sentence: string) =>
          `Zabawa bez tabletu: napisz na kartce „${sentence}”, a dziecko niech to przeczyta i narysuje.`,
      },
    },
  },
  settings: {
    childTitle: 'Dziecko',
    childName: 'Imię dziecka',
    childNameHint:
      'Tylko do nagłówka w tym panelu; zostaje na tablecie i w kopii zapasowej. Żeby kotek witał dziecko po imieniu, nagraj je w zakładce „Nagrania”, a żeby dziecko nauczyło się je czytać, dodaj je w zakładce „Słowa”.',
    lengthTitle: 'Długość sesji',
    lengths: {
      short: (tasks: number) => `Krótka – ${String(tasks)} zadań, zwykle 2–3 minuty`,
      normal: (tasks: number) => `Normalna – ${String(tasks)} zadań, zwykle 3–5 minut`,
    },
    lengthHint:
      'Pierwsze dni są krótsze, bo materiału jest jeszcze mało. Ile naprawdę trwają sesje Twojego dziecka, pokazuje zakładka „Postęp”.',
    limitTitle: 'Sesje w ciągu dnia',
    limits: { none: 'Bez limitu', one: 'Jedna dziennie' },
    limitHint:
      'Bez limitu ▶ po każdej sesji zaczyna następną. Nowa litera albo inny krok programu przychodzi i tak najwyżej raz dziennie, niekoniecznie w pierwszej sesji; tylko pierwsze trzy litery mogą przyjść jednego dnia. W pozostałych sesjach są dalsze sylaby tej litery, nowe słowa i ćwiczenie tego, co dziecko już zna. Przy jednej dziennie ▶ po sesji otwiera album z naklejkami.',
    soundTitle: 'Głośność głosu',
    volume: (percent: number) => `${String(percent)}%`,
    volumeHint: 'Głośność całego tabletu ustaw przyciskami na obudowie.',
    listen: 'Posłuchaj',
    mapTitle: 'Mapa przygody',
    showMap: 'Pokazuj mapę na początku sesji',
    tracingTitle: 'Pisanie liter palcem',
    tracing: 'Pokazuj zadania z pisaniem',
    tracingHint:
      'Dziecko prowadzi kłębek włóczki po nowej literze, a w sesji bez nowej litery po jednej, którą już zna. Ruch ręki pomaga zapamiętać kształt. To nie jest nauka pisania: litery są drukowane, takie jak w zadaniach z czytaniem, a pisanych dziecko nauczy się w szkole. Pisanie nie jest oceniane i nie wlicza się do liczby zadań w sesji.',
    caseTitle: 'Wielkie i małe litery',
    cases: {
      lower: 'Najpierw wielkie, potem małe',
      both: 'Najpierw wielkie, potem na zmianę',
      upper: 'Tylko wielkie',
    },
    caseHint:
      'Program zaczyna od wielkich liter. Małe wprowadza, gdy dziecko czyta już pierwsze 23 litery. Każde słowo pojawia się małymi literami dopiero wtedy, gdy dziecko zna wszystkie jego małe litery. Po zmianie tego ustawienia przerwana sesja może zacząć się od nowa.',
    knownTitle: 'Litery, które dziecko już zna',
    knownHint:
      'Zaznacz tylko te, które dziecko czyta jako głoski („m”, nie „em”). Zaczną się od powtórek w następnej nowej sesji; do tego czasu możesz zmienić zdanie. Szare litery są już w programie. Nagraj też ich głoski – bez nagrania litera się nie pojawi.',
    knownSmall: 'Małe litery',
    resetTitle: 'Zacznij od nowa',
    reset: 'Usuń postęp…',
    resetWarning:
      'Znikną: postęp wszystkich liter, historia sesji, album z naklejkami i mapa. Zostaną: nagrania, dodane słowa, ustawienia i zaznaczone znane litery. Tego nie da się cofnąć bez kopii zapasowej.',
    resetBackup: 'Najpierw zrób kopię',
    resetConfirm: 'Usuń postęp na zawsze',
    resetCancel: 'Anuluj',
    resetDone: 'Postęp usunięty. Następna sesja zacznie program od początku.',
    failed: (error: string) => `Nie udało się (${error}). Zmiana nie została zapisana.`,
    unavailable:
      'Nie udało się odczytać ustawień – sprawdź „Baza danych” w zakładce „O aplikacji”.',
  },
  parentLock: {
    label: 'Panel rodzica – przytrzymaj 3 sekundy',
  },
  rotate: {
    message: 'Obróć tablet poziomo',
    /**
     * Small line for the parent: on iPad the app cannot rotate itself, and a window or split
     * screen can be portrait while the tablet lies in landscape.
     */
    parentHint:
      'Ekran się nie obraca? Wyłącz blokadę orientacji w Centrum sterowania / szybkich ustawieniach. Tablet leży poziomo, a napis nie znika? Aplikacja jest w oknie lub na podzielonym ekranie – otwórz ją na całym ekranie.',
  },
  parent: {
    title: 'Panel rodzica',
    back: 'Wróć',
    diagnosticsTitle: 'Sprawdzenie urządzenia',
    version: 'Wersja aplikacji',
    platform: 'Urządzenie',
    platformNames: {
      ios: 'iPad / iPhone',
      android: 'Android',
      other: 'inne',
    },
    displayMode: 'Tryb uruchomienia',
    displayModes: {
      standalone: 'aplikacja z ekranu głównego',
      fullscreen: 'aplikacja z ekranu głównego (pełny ekran)',
      browser: 'karta przeglądarki',
    },
    iosBrowserWarning:
      'Uwaga: na iPadzie dane karty Safari i aplikacji z ekranu początkowego są oddzielne. Zainstaluj aplikację (Udostępnij → „Dodaj do ekranu początkowego”) i używaj jej tylko z ikony.',
    offline: 'Działanie offline',
    offlineOn: 'gotowe',
    offlineOff:
      'jeszcze nie – zostaw aplikację otwartą z internetem (za pierwszym razem ok. minuty)',
    /** No Service Worker / Cache Storage: non-https origin (http://192.168…) or iPadOS Lockdown Mode. */
    offlineUnsupported:
      'niedostępne – otwórz aplikację przez https:// i wyłącz dla niej Tryb blokady (Lockdown Mode)',
    update: 'Aktualizacja',
    updateStates: {
      unknown: 'jeszcze nie sprawdzono',
      checking: 'sprawdzanie…',
      upToDate: 'brak nowej wersji',
      offline: 'nie sprawdzono – tablet jest bez internetu',
      failed: 'nie udało się – sprawdź internet i spróbuj ponownie',
      downloading: 'pobieranie nowej wersji…',
      ready: 'dostępna nowa wersja',
    },
    installUpdate: 'Zainstaluj aktualizację',
    checkUpdate: 'Sprawdź aktualizacje',
    storage: 'Trwała pamięć',
    storageUsage: 'Zajęte miejsce',
    database: 'Baza danych',
    databaseStates: {
      opening: 'otwieranie…',
      open: (version: number) => `działa (wersja ${version})`,
      blocked: 'czeka – zamknij inne okna aplikacji',
      outdated: 'nowsza wersja w innym oknie – zamknij aplikację i uruchom ją ponownie',
      unavailable: (error: string) => `niedostępna (${error}) – postęp nie jest zapisywany`,
    },
    audio: 'Dźwięk',
    audioStates: {
      running: 'działa',
      suspended: 'wyłączony – dotknij ▶ na ekranie startowym',
      interrupted: 'przerwany przez system',
      closed: 'zamknięty',
      unsupported: 'nieobsługiwany',
    },
    testSound: 'Test dźwięku',
    wakeLock: 'Blokada wygaszania ekranu',
    screen: 'Ekran',
    yes: 'tak',
    no: 'nie',
    unknown: 'nieznane',
    supported: 'obsługiwana',
    notSupported: 'nieobsługiwana',
    aboutTitle: 'Autorzy i licencje',
    installTitle: 'Instalacja i sprawdzenie',
    today: {
      /** Without a limit of sessions a day. */
      unlimited: {
        title: 'Dzisiejsze sesje',
        none: 'Dziś jeszcze żadnej – dziecko zaczyna ją przyciskiem ▶.',
        done: (sessions: number) => `Ukończone: ${String(sessions)}. ▶ zaczyna następną.`,
        left: (sessions: number) =>
          `Ukończone: ${String(sessions)}. Następna przerwana – ▶ wznowi ją od miejsca przerwania.`,
      },
      title: 'Dzisiejsza sesja',
      states: {
        regular: 'Jeszcze się nie odbyła – dziecko zaczyna ją przyciskiem ▶.',
        resume: 'Przerwana – ▶ wznowi ją od miejsca przerwania.',
        extra: 'Dodatkowa sesja dozwolona – ▶ ją zacznie (tylko powtórki).',
        doneForToday: 'Zakończona. Następna jutro.',
      },
      allowExtra: 'Pozwól na dodatkową sesję dziś',
      extraUsed: 'Zakończona, dodatkowa też już była. Następna jutro.',
    },
    tabs: {
      progress: 'Postęp',
      recordings: 'Nagrania',
      words: 'Słowa',
      settings: 'Ustawienia',
      backup: 'Kopia zapasowa',
      about: 'O aplikacji',
    },
    credits:
      'Obrazki i naklejki: OpenMoji 17.0.0 (openmoji.org), licencja CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0). Głos poleceń i słów: Piper, głos pl_PL-gosia-medium, model bazowy z Hi-Fi TTS (openslr.org/109), licencja CC BY 4.0 (creativecommons.org/licenses/by/4.0). Czcionka: Andika, SIL International, licencja SIL OFL 1.1. Kotek i dźwięki reakcji: własne. Pełne teksty licencji są w pliku licencje.txt pod adresem aplikacji.',
    installSteps: [
      'iPad: najpierw zaktualizuj system, co najmniej do iPadOS 26.7.3 albo 27.2.1. W starszych wersjach bywa, że po ponownym otwarciu aplikacji nie ma dźwięku albo nagrania się nie odtwarzają.',
      `iPad (Safari): Udostępnij → „Dodaj do ekranu początkowego”, zostaw włączone „Otwórz jako aplikację” → uruchom ikonę „${appConfig.shortName}”. Twórz tylko jedną ikonę i nie usuwaj jej: postęp i nagrania należą do tej ikony.`,
      'Android (Chrome): menu ⋮ → „Zainstaluj aplikację” (nie „Dodaj skrót”). Nie czyść potem w Chrome plików cookie i danych witryn ani danych aplikacji Chrome w ustawieniach Androida: zniknęłyby postęp i nagrania.',
      'Cały ekran: na iPadzie z iPadOS 26 lub nowszym wybierz w ustawieniach wielozadaniowości tryb, w którym aplikacje zajmują cały ekran (nie aplikacje w oknach ani Stage Manager) – wtedy kontrolki okna nie zasłaniają lewego górnego rogu. Na Androidzie nie otwieraj aplikacji na podzielonym ekranie ani w wyskakującym okienku.',
      'Test offline: uruchom zainstalowaną aplikację z internetem i poczekaj, aż „Działanie offline” pokaże „gotowe” (za pierwszym razem ok. minuty). Potem zamknij ją, włącz tryb samolotowy i otwórz ponownie z ikony.',
      'Brak dźwięku? Podgłośnij tablet, sprawdź tryb cichy i dotknij ▶ na ekranie startowym.',
    ],
    childLockTitle: 'Żeby dziecko nie wyszło z aplikacji',
    childLockSteps: [
      'iPad – Dostęp nadzorowany: włącz go w Ustawienia → Dostępność. Potem otwórz aplikację, połóż tablet poziomo i naciśnij trzy razy górny przycisk (albo przycisk Początek). Wyłącz „Ruch”, wtedy ekran się nie obraca.',
      'Android – Przypinanie aplikacji: włącz je w Ustawienia → Bezpieczeństwo, z pytaniem o PIN. Potem w widoku ostatnich aplikacji dotknij ikony aplikacji i wybierz „Przypnij”. Włącz też blokadę obrotu.',
    ],
  },
  backup: {
    title: 'Kopia zapasowa',
    intro:
      'Kopia to jeden plik z postępem, ustawieniami, nagraniami i słowami, które dodajesz. To jedyny sposób, żeby przenieść dane na inny tablet albo pod inny adres aplikacji. Rób ją regularnie, na iPadzie zawsze w aplikacji uruchomionej z ikony.',
    privacy:
      'Plik zawiera imię dziecka, nagrania głosu i zdjęcia dodanych słów – przechowuj go prywatnie i nie publikuj go w internecie.',
    exportTitle: 'Zapisz kopię',
    prepare: 'Przygotuj kopię',
    preparing: 'Przygotowuję…',
    share: 'Udostępnij lub zapisz plik',
    shared: 'Gotowe.',
    downloaded:
      'Plik jest w pobranych plikach tabletu. Przenieś go też poza tablet, np. na komputer albo do chmury.',
    cancelled: 'Anulowano – możesz spróbować ponownie.',
    importTitle: 'Wczytaj kopię',
    chooseFile: 'Wybierz plik kopii',
    reading: 'Czytam plik…',
    confirmImport: 'Zastąp postęp, dołącz nagrania i słowa',
    importWarning:
      'Postęp, historia sesji i ustawienia z tego tabletu zostaną zastąpione danymi z kopii. Nagrania i dodane słowa z kopii zostaną dołączone (takie same – zastąpione).',
    cancel: 'Anuluj',
    importing: 'Wczytuję…',
    imported: 'Kopia wczytana.',
    summary: (
      sessions: number,
      from: string | null,
      to: string | null,
      items: number,
      recordings: number,
      words: number,
    ) =>
      `Sesje: ${String(sessions)}${from === null || to === null ? '' : ` (od ${from} do ${to})`}; poznane elementy: ${String(items)}; nagrania: ${String(recordings)}${words === 0 ? '' : `; dodane słowa: ${String(words)}`}.`,
    fileInfo: (name: string, sizeMb: string) => `Plik: ${name} (${sizeMb})`,
    exportedAt: (date: string, version: string) => `Kopia z ${date}, wersja aplikacji ${version}.`,
    errors: {
      notJson: 'To nie jest plik kopii (nie da się go odczytać).',
      notBackup: 'To nie jest plik kopii tej aplikacji.',
      newerFormat:
        'Ta kopia pochodzi z nowszej wersji aplikacji – najpierw zainstaluj aktualizację.',
      newerSchema:
        'Ta kopia pochodzi z nowszej wersji aplikacji – najpierw zainstaluj aktualizację.',
      invalid: 'Plik kopii jest uszkodzony.',
      failed: (error: string) => `Nie udało się (${error}).`,
      noDatabase: 'Baza danych nie działa – sprawdź wiersz „Baza danych” w zakładce „O aplikacji”.',
    },
  },
  /** The words the parent adds (SPEC §6, G30). */
  words: {
    title: 'Własne słowa',
    intro:
      'Dopisz imię dziecka, kogoś bliskiego albo psa i nagraj je. Gdy dziecko pozna pierwszą literę, będzie je słyszeć w zadaniu o niej (chyba że słowo zaczyna się inną głoską, niż mówi ta litera, jak Piotr albo Nina), a gdy opanuje wszystkie, samo je ułoży i przeczyta. Słowa, zdjęcia i nagrania zostają na tym tablecie i w kopii zapasowej.',
    none: 'Nie ma tu jeszcze żadnego słowa.',
    unavailable:
      'Nie udało się odczytać słów. To nie znaczy, że zniknęły: uruchom aplikację ponownie i sprawdź „Baza danych” w zakładce „O aplikacji”.',
    iosBrowserBlocked:
      'Na iPadzie dodawaj słowa tylko w aplikacji uruchomionej z ikony na ekranie początkowym. Słowa z karty Safari nie trafią do aplikacji.',
    add: 'Dodaj słowo',
    edit: 'Zmień',
    remove: 'Usuń słowo',
    confirmRemove: 'Usunąć słowo, jego obrazek i nagranie?',
    removeYes: 'Tak, usuń',
    cancel: 'Anuluj',
    removeFailed: (error: string) => `Nie udało się usunąć słowa (${error}).`,
    stages: {
      later: (letters: readonly string[], level: number, now: number) => {
        const waits =
          letters.length === 0
            ? 'Litery już opanowane.'
            : `Czeka na ${letters.length === 1 ? 'literę' : 'litery'}: ${letters.join(', ')}.`;
        if (level > now) {
          return `${waits} Dostępne od poziomu ${String(level)} z 7 (dziecko jest na poziomie ${String(now)}).`;
        }
        return letters.length > 0
          ? waits
          : `${waits} Słowo dojdzie jeszcze na tym poziomie, gdy program nauczy takich sylab.`;
      },
      ready: 'Wszystkie litery opanowane: słowo pojawi się w jednej z najbliższych sesji.',
      learning: 'W nauce.',
      mastered: 'Opanowane.',
    },
    inProgram:
      'Program sam uczy już tego słowa, więc ten wpis nie jest potrzebny. Możesz go usunąć.',
    damaged:
      'Zapis tego słowa jest uszkodzony, więc nie ma go w zabawie. Usuń je i dodaj jeszcze raz.',
    toRecord: (sounds: string) =>
      `Nagraj jeszcze: ${sounds}. Bez tego słowo nie pojawi się w zabawie.`,
    phonemesToRecord: (letters: string) =>
      `Brakuje nagrań głosek: ${letters}. Zrobisz je w zakładce „Nagrania”.`,
    wordHint: 'całe słowo, normalnym głosem',
    form: {
      title: 'Nowe słowo',
      text: 'Słowo',
      textHint:
        'Jedno słowo, które czyta się tak, jak się je pisze po polsku: Zosia albo Reksio, ale nie Charlie. Potem nie da się go poprawić, tylko usunąć i dodać od nowa.',
      name: 'To imię albo nazwa: także wśród małych liter zaczyna się od wielkiej',
      problems: {
        empty: '',
        foreign: 'Liter Q, V i X nie ma w polskich słowach, więc dziecko ich tu nie pozna.',
        letters:
          'Wpisz jedno słowo z samych polskich liter: bez spacji, cyfr, kresek i znaków takich jak é albo ü.',
        length: 'Słowo musi mieć od 2 do 12 liter.',
        noVowel: 'W słowie musi być samogłoska.',
        inProgram: 'Program sam uczy tego słowa.',
        twice: 'To słowo jest już na liście.',
      },
      partsProblems: {
        tooFew: 'Podziel słowo co najmniej na dwa kafelki.',
        tooMany: 'Kafelków może być najwyżej cztery.',
        noVowel: 'Kafelek z kilkoma literami musi mieć samogłoskę.',
        tooLong: 'Na kafelku zmieści się najwyżej 7 liter.',
      },
      parts: 'Kafelki, z których dziecko ułoży słowo',
      partsHint: 'Dotknij miejsca między literami, żeby podzielić słowo albo połączyć kafelki.',
      gap: (left: string, right: string) => `Podział między ${left} i ${right}`,
      number: 'Aplikacja powie',
      numbers: { sg: 'To jest…', pl: 'To są…' },
      picture: 'Obrazek',
      pictureHint:
        'Najlepiej zdjęcie jednej osoby albo rzeczy, przy każdym słowie innej. Gdy co najmniej trzy słowa mają zdjęcia, dziecko będzie też czytać słowo i wskazywać jego zdjęcie.',
      choosePhoto: 'Wybierz zdjęcie',
      chooseDrawing: 'Wybierz rysunek z aplikacji',
      photoFailed: 'Nie udało się odczytać tego zdjęcia. Wybierz inne, najlepiej w formacie JPG.',
      save: 'Zapisz słowo',
      failed: (error: string) => `Nie udało się zapisać słowa (${error}).`,
    },
  },
  recordings: {
    title: 'Nagrania rodzica',
    counter: (done: number, total: number) => `Nagrano ${String(done)} z ${String(total)}`,
    instructionsTitle: 'Jak nagrywać',
    instructions: [
      'Nagrywaj w cichym miejscu, z tabletem ok. 20–30 cm od ust. Mów normalnym głosem.',
      'Głoski wymawiaj bez dodawania „y”: „m” to „mmm”, nie „my”; „p” krótko i bezdźwięcznie, nie „py”.',
      'Samogłoski i głoski, które da się przeciągać (m, l, s, w, z, f, r, n, j, h), przeciągaj ok. 1 sekundy.',
      'Głoski b, d i g mów z głosem (gardło drży): lepszy cień „y” niż szept, który brzmi jak p, t i k.',
      'Sylaby wymawiaj wyraźnie, normalnym tempem.',
      'Po dotknięciu „Nagraj” odlicz w myślach 3-2-1 razem z ekranem i mów, gdy pojawi się „Mów teraz”. Nagranie kończy się samo i od razu je usłyszysz.',
    ],
    neededTitle: 'Nagraj najpierw (najbliższe kroki programu, po kolei)',
    neededNone: 'Wszystko, czego program potrzebuje teraz, jest nagrane.',
    unavailable:
      'Nie udało się odczytać nagrań. To nie znaczy, że zniknęły: uruchom aplikację ponownie i sprawdź „Baza danych” w zakładce „O aplikacji”.',
    missingTitle: 'Tych dźwięków zabrakło w trakcie działania aplikacji:',
    nameTitle: 'Imię dziecka',
    nameLabel: 'imię',
    nameHint: 'Nagraj samo imię, tak jak je wołasz. Bez nagrania powitanie pomija imię.',
    phonemesTitle: 'Głoski',
    syllablesTitle: 'Sylaby',
    familyTitle: (letter: string) => `Sylaby z ${letter}`,
    groupTitles: {
      closed: 'Sylaby zamknięte',
      cluster: 'Sylaby z dwiema spółgłoskami',
      softI: 'Sylaby z „i”, które tylko zmiękcza',
    },
    hints: {
      stretch: 'przeciągnij ok. 1 s',
      short: 'krótko, bez „y”',
    },
    /** The sounds of levels 6 and 7 are easily taken for one another: where to listen for them. */
    tips: {
      'ph:ł': 'krótko, bez „y”, jak na początku słowa ŁAPA',
      'ph:ż': 'przeciągnij ok. 1 s, z głosem (gardło drży), jak na początku słowa ŻABA',
      'ph:ę': 'przeciągnij ok. 1 s, przez nos, jak w słowie WĘŻE',
      'ph:sz': 'przeciągnij ok. 1 s, jak na początku słowa SZALIK',
      'ph:ń': 'przeciągnij ok. 1 s, nie „ni”, jak na końcu słowa KOŃ',
      'ph:ą': 'przeciągnij ok. 1 s, przez nos, jak w słowie WĄŻ',
      'ph:cz': 'krótko, bez „y”, jak na początku słowa CZAPKA',
      'ph:ś': 'przeciągnij ok. 1 s, nie „si”, jak na końcu słowa MIŚ',
      'ph:ć': 'krótko, nie „ci”, jak na końcu słowa PIĆ',
      'ph:dż': 'krótko, z głosem (gardło drży), jak na początku słowa DŻEM',
      'ph:ź': 'przeciągnij ok. 1 s, z głosem (gardło drży), nie „zi”, jak na początku słowa ŹREBAK',
      'ph:dz': 'krótko, z głosem (gardło drży), jak na początku słowa DZWONEK',
      'ph:dź': 'krótko, z głosem (gardło drży), nie „dzi”, jak na początku słowa DŹWIG',
    },
    inWord: (word: string) => `jak w słowie ${word}`,
    laterTitle: (letters: string) => `Na później: ${letters}`,
    laterHint:
      'Te dźwięki przydadzą się, gdy dziecko pozna wszystkie zwykłe litery: przy jednej sesji dziennie po mniej więcej trzech–czterech miesiącach, przy dwóch po dwóch. Kiedy przyjdzie ich pora, pojawią się na górze tej zakładki. Ó, RZ i CH brzmią jak U, Ż i H, więc nie trzeba ich nagrywać.',
    status: {
      recorded: 'nagrane',
      generated: 'jest plik (głos syntezatora)',
      missing: 'brak',
    },
    record: 'Nagraj',
    rerecord: 'Nagraj ponownie',
    play: 'Odsłuchaj',
    remove: 'Usuń',
    confirmRemove: 'Na pewno usunąć?',
    cancel: 'Anuluj',
    opening: 'Otwieram mikrofon…',
    countdown: (n: number) => `${String(n)}…`,
    speakNow: 'Mów teraz',
    processing: 'Zapisuję…',
    results: {
      saved: 'Zapisano.',
      nothing: 'Nic nie usłyszałem – spróbuj jeszcze raz, trochę głośniej.',
      denied:
        'Brak dostępu do mikrofonu. Zezwól na mikrofon dla tej aplikacji w ustawieniach przeglądarki lub systemu i spróbuj ponownie.',
      unsupported: 'To urządzenie lub ta przeglądarka nie pozwala nagrywać.',
      undecodable:
        'Tablet nie potrafi odtworzyć tego nagrania, więc nie zostało zapisane. Zaktualizuj system tabletu (na iPadzie co najmniej iPadOS 26.7.3 albo 27.2.1) i spróbuj ponownie.',
      failed: (error: string) => `Nie udało się nagrać (${error}).`,
      removeFailed: (error: string) => `Nie udało się usunąć (${error}).`,
    },
    iosBrowserBlocked:
      'Na iPadzie nagrywaj tylko w aplikacji uruchomionej z ikony na ekranie początkowym. Nagrania z karty Safari nie trafią do aplikacji.',
  },
} as const;
