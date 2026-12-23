import { readFileSync } from 'node:fs';

/**
 * Served next to the app (vite.config.ts emits it, the service worker stores it): MIT, ISC and the
 * SIL Open Font License ask that their text goes with every copy, and the app itself shows no links.
 */
export const LICENCES_FILE = 'licencje.txt';

/**
 * npm packages whose code or files are part of the build. tests/scripts/licences.test.ts guards the
 * app's own dependencies, e2e/pwa.spec.ts what the build adds.
 */
const PACKAGES: ReadonlyArray<{ name: string; use: string }> = [
  { name: '@fontsource/andika', use: 'czcionka Andika (SIL International), tylko potrzebne znaki' },
  { name: 'react', use: 'interfejs' },
  { name: 'react-dom', use: 'interfejs' },
  { name: 'scheduler', use: 'interfejs (część React)' },
  { name: 'idb', use: 'zapis postępu i nagrań na tablecie' },
  { name: 'workbox-core', use: 'działanie bez internetu' },
  { name: 'workbox-precaching', use: 'działanie bez internetu' },
  { name: 'workbox-routing', use: 'działanie bez internetu' },
  { name: 'workbox-strategies', use: 'działanie bez internetu' },
  { name: '@trickfilm400/rollup-plugin-off-main-thread', use: 'początek pliku sw.js' },
  { name: 'vite', use: 'początek głównego skryptu' },
];

const WORKS = `Obrazki słów i naklejki: OpenMoji 17.0.0, https://openmoji.org
Licencja CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/
Plików nie zmieniono.

Głos poleceń, sylab i słów: Piper, głos pl_PL-gosia-medium (dane głosu: CC0)
Model bazowy z Hi-Fi TTS, https://www.openslr.org/109/ (czyta Cori Samuel)
Licencja CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
Nagrania powstały z syntezatora, przycięto je z ciszy i wyrównano ich głośność.
`;

const RULE = '='.repeat(72);

function readPackageFile(name: string, file: string): string {
  return readFileSync(new URL(`../node_modules/${name}/${file}`, import.meta.url), 'utf8');
}

/** The package's own licence: Vite's file goes on with those of the tools it is made of. */
function licenceOf(name: string): string {
  const text = readPackageFile(name, name === 'vite' ? 'LICENSE.md' : 'LICENSE');
  const others = text.indexOf('# Licenses of bundled dependencies');
  return (others < 0 ? text : text.slice(0, others)).trim();
}

/** The whole file, from the installed packages: always the versions that are shipped. */
export function licencesText(): string {
  const packages = PACKAGES.map(({ name, use }) => {
    const { version, license } = JSON.parse(readPackageFile(name, 'package.json')) as {
      version: string;
      license: string;
    };
    return `${name} ${version} – ${use} (${license})\n\n${licenceOf(name)}\n`;
  });
  return ['Utwory i programy innych autorów w tej aplikacji\n', WORKS, ...packages].join(
    `\n${RULE}\n\n`,
  );
}
