import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { normalizeBase } from './src/config/base';
import { createManifest } from './src/config/manifest';
import { CONTENT_SECURITY_POLICY } from './src/config/csp';
import { fillHtmlPlaceholders } from './src/config/html';
import { precacheList, VERSION_FILE } from './src/config/precache';
import { LICENCES_FILE, licencesText } from './scripts/licences';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const base = normalizeBase(process.env.BASE_PATH);
const builtAt = new Date().toISOString();
let outDir = '';
let written = false;

/** Fills %APP_NAME% etc. in index.html from src/config/app.config.ts (dev and build). */
function appConfigHtmlPlugin(): Plugin {
  return {
    name: 'czytanie:app-config-html',
    transformIndexHtml: { order: 'pre', handler: (html) => fillHtmlPlaceholders(html) },
  };
}

/** Adds the CSP <meta> right after <meta charset> in production builds only. */
function cspMetaPlugin(): Plugin {
  const anchor = '<meta charset="UTF-8" />';
  return {
    name: 'czytanie:csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!html.includes(anchor))
          throw new Error(`CSP plugin: "${anchor}" not found in index.html`);
        return html.replace(
          anchor,
          `${anchor}\n    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
        );
      },
    },
  };
}

/** Puts the licence texts of everything we ship next to the app. */
function licencesPlugin(): Plugin {
  return {
    name: 'czytanie:licences',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: LICENCES_FILE, source: licencesText() });
    },
  };
}

/** The last file of a version (src/config/precache.ts). Its text is only for people. */
function versionPlugin(): Plugin {
  return {
    name: 'czytanie:version',
    apply: 'build',
    configResolved({ root, build }) {
      outDir = resolve(root, build.outDir);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: VERSION_FILE, source: builtAt });
    },
    writeBundle() {
      written = true;
    },
  };
}

/** The page as it is published. */
function pageIntegrity(): string {
  const page = readFileSync(resolve(outDir, 'index.html'));
  return `sha256-${createHash('sha256').update(page).digest('base64')}`;
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Part of the bundle (the parent panel shows it), so the bundle has another name in every
    // version, also when only a sound was changed. Without that the page cannot tell a new version
    // from its own (src/pwa/stored.ts).
    __BUILD_SHA__: JSON.stringify(
      process.env.GITHUB_SHA?.slice(0, 7) ?? `local ${builtAt.slice(11, 19)}`,
    ),
    __BUILD_DATE__: JSON.stringify(builtAt),
  },
  plugins: [
    react(),
    appConfigHtmlPlugin(),
    cspMetaPlugin(),
    licencesPlugin(),
    versionPlugin(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // src/pwa/updates.ts registers it
      manifest: createManifest(base),
      // globPatterns below is the single source of the precache list. includeAssets /
      // includeManifestIcons would add the same icons a second time (the plugin does not
      // de-duplicate them against globPatterns).
      includeManifestIcons: false,
      workbox: {
        // Workbox's default is only js/wasm/css/html. The plugin itself adds manifest.webmanifest,
        // so "webmanifest" is deliberately not listed here.
        // mp3: the generated phrases, syllables and words (each a few KB; a file above 2 MiB would
        // need maximumFileSizeToCacheInBytes).
        // txt: the version, and the licences, so that their address shows them and not the app
        // (NavigationRoute).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,mp3,txt}'],
        manifestTransforms: [
          // Also called after a build that failed: an error from here (no page, no bundle) would
          // take the place of the real one.
          (files) => ({
            manifest: written
              ? precacheList(files, { time: builtAt, pageIntegrity: pageIntegrity() })
              : files,
          }),
        ],
        // The app is opened at the address of its folder. NavigationRoute answers it, and when the
        // stored page is gone, it takes the one that the server has now. The precache route would
        // take only the page of its own version (`integrity`), and after a release there is none.
        directoryIndex: null,
        cleanupOutdatedCaches: true,
        // The first installed version takes over the page it was installed from: the app works
        // offline at once, without being reopened. An update still waits (registerType 'prompt').
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  // `host: true` exposes the server on the LAN; *.trycloudflare.com lets a cloudflared quick
  // tunnel (temporary HTTPS for testing on a real iPad, see README) reach the server.
  server: { host: true, allowedHosts: ['.trycloudflare.com'] },
  preview: { host: true, allowedHosts: ['.trycloudflare.com'] },
});
