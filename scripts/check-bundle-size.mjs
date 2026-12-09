// Fails when the app bundle (JS + CSS in dist/assets, gzip) exceeds the SPEC §9 budget.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_BYTES = 500 * 1024;
const assetsDir = new URL('../dist/assets/', import.meta.url);

let files;
try {
  files = readdirSync(assetsDir).filter((name) => /\.(js|css)$/.test(name));
} catch {
  console.error('dist/assets not found - run `npm run build` first.');
  process.exit(1);
}

let total = 0;
for (const name of files) {
  const size = gzipSync(readFileSync(new URL(name, assetsDir)), { level: 9 }).length;
  total += size;
  console.log(`${(size / 1024).toFixed(1).padStart(8)} KB  ${name}`);
}
console.log(
  `${(total / 1024).toFixed(1).padStart(8)} KB  total gzip (limit ${LIMIT_BYTES / 1024} KB)`,
);

if (total > LIMIT_BYTES) {
  console.error('Bundle size budget exceeded.');
  process.exit(1);
}
