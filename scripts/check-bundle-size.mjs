// SPEC §9: "Rozmiar paczki aplikacji (bez audio) < 500 KB gzip". Counts every file the build
// puts in dist/ (JS, CSS, HTML, fonts, icons, manifest, service worker), each gzipped at level 9,
// except audio files and source maps. Fails when the total exceeds the budget or dist/ does not
// look like a build (no index.html or no .js file).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const LIMIT_BYTES = 500 * 1024;
const AUDIO_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|webm)$/i;
const distDir = fileURLToPath(new URL('../dist/', import.meta.url));

/** Audio has no size budget ("bez audio"); source maps are never downloaded by the app. */
function isCounted(path) {
  return !AUDIO_FILE.test(path) && !/(^|\/)audio\//.test(path) && !path.endsWith('.map');
}

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('dist/index.html not found - run `npm run build` first.');
  process.exit(1);
}

const files = readdirSync(distDir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(distDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .filter(isCounted)
  .sort();

if (!files.some((path) => path.endsWith('.js'))) {
  console.error('No .js file in dist/ - run `npm run build` first.');
  process.exit(1);
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1).padStart(8)} KB`;
let total = 0;
let scriptsAndStyles = 0;
for (const path of files) {
  const size = gzipSync(readFileSync(join(distDir, path)), { level: 9 }).length;
  total += size;
  if (/\.(js|css)$/.test(path)) scriptsAndStyles += size;
  console.log(`${kb(size)}  ${path}`);
}
console.log(`${kb(scriptsAndStyles)}  JS + CSS only (for information)`);
console.log(
  `${kb(total)}  total gzip, whole package without audio (limit ${LIMIT_BYTES / 1024} KB)`,
);

if (total > LIMIT_BYTES) {
  console.error('Bundle size budget exceeded.');
  process.exit(1);
}
