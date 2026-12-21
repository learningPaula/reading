// `npm run pictures`: copies the OpenMoji SVGs that the curriculum uses into public/pictures/
// (committed and precached; the app never loads anything from node_modules at runtime).
// Removes pictures no word uses any more. Runs src/content through Vite's module runner.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport(join(root, 'src/content/curriculum.ts'), {
  configFile: false,
  logLevel: 'error',
});
const hexcodes = new Set([...module.wordPictures.values()].map((p) => p.hexcode));
const target = join(root, 'public/pictures');
mkdirSync(target, { recursive: true });
for (const file of readdirSync(target)) {
  if (!hexcodes.has(file.replace(/\.svg$/, ''))) rmSync(join(target, file));
}
for (const hexcode of hexcodes) {
  copyFileSync(
    join(root, 'node_modules/openmoji/color/svg', `${hexcode}.svg`),
    join(target, `${hexcode}.svg`),
  );
}
console.log(`${String(hexcodes.size)} pictures in public/pictures/`);
