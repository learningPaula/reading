// Runs scripts/generate-audio.ts through Vite's module runner, so it can import the app's
// TypeScript content (src/content) without a build step. No vite.config: no app plugins needed.
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module } = await runnerImport(
  fileURLToPath(new URL('./generate-audio.ts', import.meta.url)),
  {
    configFile: false,
    logLevel: 'error',
  },
);
module.main(process.argv.slice(2));
