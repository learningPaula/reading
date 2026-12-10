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
    installSteps: [
      `iPad (Safari): Udostępnij → „Dodaj do ekranu początkowego”, zostaw włączone „Otwórz jako aplikację” → uruchom ikonę „${appConfig.shortName}”. Twórz tylko jedną ikonę i nie usuwaj jej: postęp i nagrania należą do tej ikony.`,
      'Android (Chrome): menu ⋮ → „Zainstaluj aplikację” (nie „Dodaj skrót”).',
      'Cały ekran: na iPadzie z iPadOS 26 lub nowszym wybierz w ustawieniach wielozadaniowości tryb, w którym aplikacje zajmują cały ekran (nie aplikacje w oknach ani Stage Manager) – wtedy kontrolki okna nie zasłaniają lewego górnego rogu. Na Androidzie nie otwieraj aplikacji na podzielonym ekranie ani w wyskakującym okienku.',
      'Test offline: uruchom zainstalowaną aplikację z internetem i poczekaj, aż „Działanie offline” pokaże „gotowe”. Potem zamknij ją, włącz tryb samolotowy i otwórz ponownie z ikony.',
      'Brak dźwięku? Podgłośnij tablet, sprawdź tryb cichy i dotknij ▶ na ekranie startowym.',
      'Żeby dziecko nie wyszło z aplikacji: iPad – Dostęp nadzorowany (Ustawienia → Dostępność; uruchom w poziomie i wyłącz „Ruch”, wtedy ekran się nie obraca); Android – blokada obrotu i Przypinanie aplikacji z PIN-em (Ustawienia → Bezpieczeństwo).',
    ],
  },
} as const;
