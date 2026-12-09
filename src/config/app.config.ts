/**
 * The single place to rename the app or the mascot and to change the manifest colours
 * (SPEC.md: "Nazwa robocza i maskotka są do zmiany w jednym pliku konfiguracyjnym").
 * The UI palette is the --color-* variables in src/app/global.css.
 */
export const appConfig = {
  name: 'Czytam z Sówką',
  shortName: 'Sówka',
  description: 'Codzienna, krótka nauka czytania po polsku dla przedszkolaka.',
  mascot: { name: 'Sówka' },
  colors: {
    /** Browser UI / status bar colour. */
    theme: '#2E5E8C',
    /** Splash-screen background while the installed app starts. */
    background: '#FFF7E6',
  },
} as const;
