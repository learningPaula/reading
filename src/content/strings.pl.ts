import { appConfig } from '../config/app.config';

/** Every UI text lives here (SPEC §9). The child never has to read: these are for parents and screen readers. */
export const strings = {
  start: {
    play: 'Zaczynamy!',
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
    offlineOff: 'jeszcze nie – otwórz aplikację ponownie',
    /** No Service Worker / Cache Storage: non-https origin (http://192.168…) or iPadOS Lockdown Mode. */
    offlineUnsupported:
      'niedostępne – otwórz aplikację przez https:// i wyłącz dla niej Tryb blokady (Lockdown Mode)',
    update: 'Aktualizacja',
    updateAvailable: 'dostępna nowa wersja',
    upToDate: 'brak nowej wersji',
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
    installTitle: 'Instalacja i sprawdzenie',
    tabs: {
      device: 'Urządzenie',
      recordings: 'Nagrania',
      backup: 'Kopia zapasowa',
    },
    credits:
      'Głos poleceń i słów: Piper, głos pl_PL-gosia-medium (model bazowy z Hi-Fi TTS, CC BY 4.0). Czcionka Andika (SIL OFL). Szczegóły w pliku CREDITS.md w repozytorium aplikacji.',
    installSteps: [
      `iPad (Safari): Udostępnij → „Dodaj do ekranu początkowego”, zostaw włączone „Otwórz jako aplikację” → uruchom ikonę „${appConfig.shortName}”. Twórz tylko jedną ikonę i nie usuwaj jej: postęp i nagrania należą do tej ikony.`,
      'Android (Chrome): menu ⋮ → „Zainstaluj aplikację” (nie „Dodaj skrót”).',
      'Cały ekran: na iPadzie z iPadOS 26 lub nowszym wybierz w ustawieniach wielozadaniowości tryb, w którym aplikacje zajmują cały ekran (nie aplikacje w oknach ani Stage Manager) – wtedy kontrolki okna nie zasłaniają lewego górnego rogu. Na Androidzie nie otwieraj aplikacji na podzielonym ekranie ani w wyskakującym okienku.',
      'Test offline: uruchom zainstalowaną aplikację z internetem i poczekaj, aż „Działanie offline” pokaże „gotowe”. Potem zamknij ją, włącz tryb samolotowy i otwórz ponownie z ikony.',
      'Brak dźwięku? Podgłośnij tablet, sprawdź tryb cichy i dotknij ▶ na ekranie startowym.',
      'Żeby dziecko nie wyszło z aplikacji: iPad – Dostęp nadzorowany (Ustawienia → Dostępność; uruchom w poziomie i wyłącz „Ruch”, wtedy ekran się nie obraca); Android – blokada obrotu i Przypinanie aplikacji z PIN-em (Ustawienia → Bezpieczeństwo).',
    ],
  },
  recordings: {
    title: 'Nagrania rodzica',
    counter: (done: number, total: number) => `Nagrano ${String(done)} z ${String(total)}`,
    instructionsTitle: 'Jak nagrywać',
    instructions: [
      'Nagrywaj w cichym miejscu, z tabletem ok. 20–30 cm od ust. Mów normalnym głosem.',
      'Głoski wymawiaj bez dodawania „y”: „m” to „mmm”, nie „my”; „p” krótko i bezdźwięcznie, nie „py”.',
      'Samogłoski i głoski, które da się przeciągać (m, l, s, w, z, f, r, n, j, h), przeciągaj ok. 1 sekundy.',
      'Sylaby wymawiaj wyraźnie, normalnym tempem.',
      'Po dotknięciu „Nagraj” odlicz w myślach 3-2-1 razem z ekranem i mów, gdy pojawi się „Mów teraz”. Nagranie kończy się samo i od razu je usłyszysz.',
    ],
    neededTitle: 'Nagraj najpierw (bieżąca i następna literka)',
    neededNone: 'Wszystko, czego program potrzebuje teraz, jest nagrane.',
    neededUnknown: 'Nie udało się odczytać postępu – nagraj głoski i sylaby od początku listy.',
    missingTitle: 'Tych dźwięków zabrakło w trakcie działania aplikacji:',
    nameTitle: 'Imię dziecka',
    nameLabel: 'imię',
    nameHint: 'Nagraj samo imię, tak jak je wołasz. Bez nagrania powitanie pomija imię.',
    phonemesTitle: 'Głoski',
    syllablesTitle: 'Sylaby',
    familyTitle: (letter: string) => `Sylaby z ${letter}`,
    closedTitle: 'Sylaby zamknięte',
    hints: {
      stretch: 'przeciągnij ok. 1 s',
      short: 'krótko, bez „y”',
    },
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
      failed: (error: string) => `Nie udało się nagrać (${error}).`,
    },
    iosBrowserBlocked:
      'Na iPadzie nagrywaj tylko w aplikacji uruchomionej z ikony na ekranie początkowym. Nagrania z karty Safari nie trafią do aplikacji.',
  },
} as const;
