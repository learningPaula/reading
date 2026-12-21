/**
 * The single place to rename the app or the mascot and to change the manifest colours
 * (SPEC.md: "Nazwa robocza i maskotka są do zmiany w jednym pliku konfiguracyjnym").
 * The UI palette is the --color-* variables in src/app/global.css.
 */
export const appConfig = {
  name: 'Czytam z Kotkiem',
  shortName: 'Kotek',
  /** Start of the backup's file name. (Technical names, such as the database, never change.) */
  fileName: 'czytam-z-kotkiem',
  description: 'Codzienna, krótka nauka czytania po polsku dla przedszkolaka.',
  mascot: { name: 'Kotek' },
  colors: {
    /** Browser UI / status bar colour. */
    theme: '#2E5E8C',
    /** Splash-screen background while the installed app starts. */
    background: '#FFF7E6',
  },
} as const;
