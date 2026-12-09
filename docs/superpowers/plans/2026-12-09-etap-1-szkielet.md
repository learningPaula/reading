# Etap 1 – Szkielet aplikacji: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vite + React + TypeScript PWA skeleton of "Czytam z Sówką" whose Start screen unlocks audio, blocks child-unfriendly gestures, keeps the app in landscape where the platform allows it (Android) and shows a rotate overlay elsewhere (iPad cannot lock orientation), installs on a tablet, opens offline, and deploys to GitHub Pages under a sub-path (SPEC.md §11 "Etap 1").

**Architecture:** Single-page app with state-based screen switching (no router, no URL paths, so GitHub Pages needs no rewrite rules). Platform quirks (gestures, fullscreen, orientation, storage persistence, audio unlock) live in small framework-free modules under `src/platform` and `src/audio`. Each has Vitest unit tests that inject fake `window`/`navigator` objects. vite-plugin-pwa (generateSW, `registerType: 'prompt'`) precaches the whole app; a waiting update is applied only from the parent screen, never during a child's session. The build base path comes from `BASE_PATH`, so the same code deploys to `https://<user>.github.io/<repo>/` or to a root domain.

**Tech Stack (versions verified on 2026-12-09 and pinned exactly):** Vite 8.4.2 + @vitejs/plugin-react 6.3.1, React 19.3.1, TypeScript 6.0.3 (strict), CSS Modules, vite-plugin-pwa 2.0.0 (Workbox 7.4.1) + @vite-pwa/assets-generator 2.0.0, @fontsource/andika 5.3.1 (self-hosted, latin + latin-ext only), Vitest 5.1.2 + jsdom 31.0.1 + Testing Library (react 16.3.3, jest-dom 8.0.0), Playwright 1.65.2 (Chromium "Android tablet" + WebKit "iPad" projects), ESLint 10.16.0 (flat config, typescript-eslint 8.75.0 type-checked) + Prettier 3.10.2, GitHub Actions → GitHub Pages. Node 24 (local 24.18.0; engines `^24.15.0 || >=26.0.0`).

---

## Verified platform facts this plan relies on (research of 2026-12-09 — do not "fix" these back)

- **TypeScript must stay on 6.0.3.** npm `latest` is TypeScript 7.0.x, which ships no compiler API; typescript-eslint 8.75 requires `typescript >=4.8.4 <6.1.0` and crashes with TS 7. TS 6 defaults `types` to `[]`, so ambient types are listed explicitly.
- **Fullscreen API only on Android.** On iPad the Fullscreen API shows an exit button that cannot be hidden, exits on a downward swipe and keeps the status bar; the installed home-screen app is already chrome-less. So `enterFullscreen()` does nothing on iOS/iPadOS. iPadOS Safari sends a Mac user agent by default: a `Macintosh` UA with `maxTouchPoints > 1` is iPadOS.
- **Installed-app detection must accept `(display-mode: fullscreen)`.** With manifest `display: "fullscreen"`, installed apps match `fullscreen` (not `standalone`) on Android (WebAPK) and on iOS (WebKit bug 264218). A Chrome tab in Fullscreen API mode also matches it, so that case is excluded by checking `document.fullscreenElement`.
- **Orientation:** iPad has no `screen.orientation.lock` (calling it would throw a TypeError, so check it exists) and ignores manifest `orientation`. Android tablets on Android 16+ may ignore orientation requests even when `lock()` resolves. The CSS portrait overlay is therefore always present.
- **User activation order in the Start tap:** audio unlock first (`navigator.audioSession.type = 'playback'`, then silent buffer + `resume()`), `storage.persist()`, and `requestFullscreen()` LAST (Safari 27.3+ consumes user activation on that call). `pointerdown`/`touchstart` are not activation events; use `click`.
- **Fonts:** Polish needs Fontsource's `latin` AND `latin-ext` subsets (Ó/ó live in latin, Ą–Ż in latin-ext). Importing the package's `400.css`/`700.css` would precache cyrillic + vietnamese files too (~700 KB), and the per-subset CSS files have no `unicode-range`. So the app has its own `src/app/fonts.css` with four `@font-face` rules pointing at `@fontsource/andika/files/andika-{latin,latin-ext}-{400,700}-normal.woff2`.
- **Precache:** Workbox precaches only `**/*.{js,wasm,css,html}` by default, so `globPatterns` must list svg/png/ico/woff2. vite-plugin-pwa adds `manifest.webmanifest` and the manifest icons itself (do not add `webmanifest` to the glob). Files above 2 MiB are skipped/fail the build (`maximumFileSizeToCacheInBytes`) — relevant from Etap 3 (MP3s).
- **Service worker updates:** iOS resumes a backgrounded app without a navigation, so no automatic update check happens; call `registration.update()` on `visibilitychange` and when the parent screen opens. Never rename `sw.js`: update checks fetch the registered script URL, and the installed app's cached code keeps registering that same URL, so after a rename every check would 404 and the app would stay frozen on the old version.
- **Safe areas / corners:** iPadOS 26 windowed mode draws window controls over the top-left corner, and the status-bar/safe-area inset is buggy (WebKit 301994: `env(safe-area-inset-top)` sometimes 0). Keep tap targets out of the top-left corner and at least `max(env(safe-area-inset-top), 24px)` from the top edge.
- **Playwright:** service workers/offline can only be asserted in Chromium; WebKit is used for layout, gestures CSS and audio unlock.
- **GitHub Actions majors (Node 24 runtimes):** `actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`, `actions/upload-artifact@v7`.
- **Lighthouse has no PWA category any more** (removed in v12): installability/offline is verified by the Playwright Chromium tests, the DevTools Application panel and a real-tablet checklist.

---

## Ground rules for the implementer

- Work ONLY in the feature worktree `.worktrees/feat-skeleton` (branch `feat/skeleton`). Never touch the `main` checkout.
- Do not modify `ANALIZA.md` or `SPEC.md`. `docs/HOSTING.md` and `docs/UWAGI-DO-SPECYFIKACJI.md` are written by the orchestrator. Do not edit them either.
- Commits use Conventional Commits in English, with no `Co-Authored-By` lines. Stage files by name (never `git add -A` / `git add .`) and never use `--no-verify`.
- Every user-facing string goes in `src/content/strings.pl.ts`.
- Anything that needs user activation (audio unlock, fullscreen, orientation lock) is called **synchronously inside a `click` handler, before the first `await`**. On touch devices `pointerdown` is NOT an activation-triggering event; `click`, `pointerup` and `touchend` are.
- If a library API differs from this plan in the installed version, adapt minimally, keep the behaviour, and list the deviation in your final report.
- Dependencies are pinned to the exact versions in Task 1 (`.npmrc` has `save-exact=true`). Do not bump majors, and never install `typescript@latest` (7.x breaks typescript-eslint).
- Plain TypeScript, strict mode. No `any` (use `unknown` + narrowing or small local types).
- Platform workarounds go in `src/platform/*` (pure functions taking `window`/`navigator`/`document` as parameters with defaults, so tests inject fakes). Feature-detect APIs; use `detectPlatform()` only for behaviour that must differ per platform (e.g. fullscreen).

## File map

| Path | Responsibility |
|---|---|
| `package.json`, `.nvmrc` | scripts, dependencies, Node 24 |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | TS project references (app / tooling) |
| `vite.config.ts` | Vite + React + PWA + CSP meta injection, `BASE_PATH`, build-time constants |
| `vitest.config.ts`, `tests/setup.ts` | unit-test config (jsdom, no PWA plugin) |
| `playwright.config.ts`, `e2e/*.spec.ts` | e2e against the production build served under `/czytanie/` |
| `eslint.config.js`, `.prettierrc.json`, `.prettierignore` | lint/format |
| `pwa-assets.config.ts`, `public/icon.svg`, generated `public/*.png`, `public/favicon.ico` | app icons |
| `index.html` | head meta for tablets / iOS home-screen |
| `src/config/app.config.ts` | ONE place for app name, mascot name, colours (SPEC: "do zmiany w jednym pliku") |
| `src/config/base.ts` | `normalizeBase()` for `BASE_PATH` |
| `src/config/manifest.ts` | `createManifest(base)` (pure) |
| `src/config/csp.ts` | Content-Security-Policy string |
| `src/main.tsx` | bootstrap: fonts, global CSS, gesture guards, audio auto-resume, PWA provider |
| `src/app/App.tsx` (+ `.module.css`), `src/app/global.css` | screen state machine, global resets |
| `src/app/RotateOverlay.tsx` (+css) | "rotate the tablet" overlay in portrait (pure CSS media query) |
| `src/app/ParentLockButton.tsx` (+css) | 3-second hold → parent screen (full gate comes in Etap 7) |
| `src/screens/StartScreen.tsx` (+css) | mascot + ▶; unlock audio, fullscreen, orientation lock, persistent storage |
| `src/screens/parent/ParentScreen.tsx` (+css) | placeholder parent panel: device diagnostics + install instructions + SW update |
| `src/platform/gestures.ts` | block pinch / long-press menu / selection / drag / double-tap |
| `src/platform/platform.ts` | `detectPlatform()` returns ios, android or other (iPadOS Mac-UA aware) |
| `src/platform/display.ts` | `getDisplayMode()`, `isStandalone()`, `isFullscreen()`, `enterFullscreen()` (Android only) |
| `src/app/fonts.css` | Andika `@font-face` rules: latin + latin-ext, 400 + 700 only |
| `src/platform/orientation.ts` | `tryLockLandscape()` |
| `src/platform/storage.ts` | `requestPersistentStorage()`, `getStorageInfo()` |
| `src/audio/audioContext.ts` | single AudioContext, `unlockAudio()`, auto-resume after iOS interruptions, `useAudioState()` |
| `src/audio/chime.ts` | synthesized confirmation chime (no audio files in Etap 1) |
| `src/pwa/pwaStatus.ts` | context + hook (no virtual-module import, so it can be tested) |
| `src/pwa/PwaProvider.tsx` | wraps `virtual:pwa-register/react`, periodic update checks |
| `src/content/strings.pl.ts` | all UI strings |
| `src/ui/Mascot.tsx` (+css), `src/ui/icons.tsx` | SVG owl (moods: idle, happy), small SVG icons |
| `scripts/check-bundle-size.mjs` | fails if JS+CSS > 500 KB gzip (SPEC §9) |
| `.github/workflows/deploy.yml` | CI (lint, types, unit, e2e) + deploy to GitHub Pages |
| `CLAUDE.md`, `README.md` | project rules; how to run, deploy, install on a tablet |

---

### Task 1: Tooling scaffold

**Files:**
- Create: `package.json`, `.nvmrc`, `.npmrc`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `vitest.config.ts`, `tests/setup.ts`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/vite-env.d.ts`, `tests/smoke.test.ts`

- [ ] **Step 1: Create `package.json`, `.nvmrc` and `.npmrc`**

`.nvmrc`:
```
24
```

`.npmrc` (several packages are 0.x or brand-new majors, so pin exact versions):
```
save-exact=true
```

`package.json` (versions are installed in Step 2; do not hand-write them):
```json
{
  "name": "czytam-z-sowka",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "engines": { "node": "^24.15.0 || >=26.0.0" },
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc -b",
    "lint": "eslint . && prettier --check .",
    "format": "prettier --write .",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "check:size": "node scripts/check-bundle-size.mjs",
    "check": "npm run lint && npm run typecheck && npm test && npm run build && npm run check:size",
    "icons": "pwa-assets-generator"
  }
}
```

- [ ] **Step 2: Install dependencies (exact, verified-compatible set)**

This exact set was installed together on Node 24.18 / npm 11.16 on 2026-12-09 with no `ERESOLVE`, and build, tsc, type-aware ESLint, Vitest and a Playwright offline test all passed:
```bash
npm install react@19.3.1 react-dom@19.3.1 @fontsource/andika@5.3.1
npm install -D vite@8.4.2 @vitejs/plugin-react@6.3.1 typescript@6.0.3 @types/react@19.3.3 @types/react-dom@19.3.0 @types/node@24.19.4 \
  vite-plugin-pwa@2.0.0 workbox-window@7.4.1 @vite-pwa/assets-generator@2.0.0 \
  vitest@5.1.2 jsdom@31.0.1 @testing-library/react@16.3.3 @testing-library/dom@10.4.2 @testing-library/jest-dom@8.0.0 \
  @playwright/test@1.65.2 \
  eslint@10.16.0 @eslint/js@10.0.1 typescript-eslint@8.75.0 eslint-plugin-react-hooks@7.1.1 eslint-plugin-react-refresh@0.5.8 globals@17.15.0 \
  prettier@3.10.2
npm ls vite vite-plugin-pwa vitest typescript
```
Expected: no `ERESOLVE` / peer-dependency errors; `typescript@6.0.3`. Notes:
- No `eslint-config-prettier`: the presets used below contain no formatting rules, and Prettier runs separately (`prettier --check`).
- npm 11.16 prints an advisory about unreviewed install scripts (e.g. `fsevents`, an optional macOS dependency of Vite). If it does, run `npm approve-scripts fsevents` (npm 12 blocks unapproved scripts by default) and commit the resulting `package.json` change; report what it wrote. If the command does not exist in the installed npm, skip it and say so.

- [ ] **Step 3: TypeScript configs**

`tsconfig.json`:
```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }]
}
```

`tsconfig.app.json`:
```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "types": ["vite/client", "vite-plugin-pwa/react"],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "noUncheckedSideEffectImports": true,
    "erasableSyntaxOnly": true
  },
  "include": ["src", "tests"]
}
```

`tsconfig.node.json`:
```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "ES2023",
    "lib": ["ES2023", "DOM"],
    "module": "ESNext",
    "types": ["node"],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true,
    "erasableSyntaxOnly": true
  },
  "include": ["vite.config.ts", "vitest.config.ts", "playwright.config.ts", "pwa-assets.config.ts", "e2e"]
}
```
(`DOM` is in the node lib list because Playwright specs call `page.evaluate(() => navigator…)`. TypeScript 6 defaults `types` to `[]` and `strict` to true, so keep the explicit `types` lists; do not add `baseUrl` (deprecated in TS 6). If any option is unknown to the installed TypeScript, remove only that option.)

- [ ] **Step 4: Minimal Vite + Vitest config, HTML and app**

`vite.config.ts` (temporary; PWA is added in Task 3):
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: true },
});
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify('0.0.0-test'),
    __BUILD_SHA__: JSON.stringify('test'),
    __BUILD_DATE__: JSON.stringify('2026-01-01T00:00:00.000Z'),
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
```

`tests/setup.ts`:
```ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
```

`src/vite-env.d.ts`:
```ts
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string;
declare const __BUILD_SHA__: string;
declare const __BUILD_DATE__: string;
```

`index.html` (final head comes in Task 3):
```html
<!doctype html>
<html lang="pl">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
    />
    <title>Czytam z Sówką</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/app/App.tsx`:
```tsx
export function App() {
  return <main data-testid="start-screen">Czytam z Sówką</main>;
}
```

`src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`tests/smoke.test.ts` (keeps `vitest run` green until real tests exist; delete it in Task 2):
```ts
import { expect, it } from 'vitest';

it('test runner works', () => {
  expect(1 + 1).toBe(2);
});
```

- [ ] **Step 5: ESLint + Prettier**

`eslint.config.js` (type-aware: catches floating promises in the audio/fullscreen code; this exact shape was verified with the pinned versions):
```js
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'coverage', 'playwright-report', 'test-results', 'blob-report', '.worktrees']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite(),
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['*.config.{ts,js}', 'scripts/**/*.{js,mjs}', 'e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Assertions such as expect(obj.method).toHaveBeenCalled() are fine in tests.
    files: ['tests/**/*.{ts,tsx}', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/unbound-method': 'off' },
  },
]);
```
Every `.ts`/`.tsx` file must belong to `tsconfig.app.json` or `tsconfig.node.json` (type-aware linting needs it); add new top-level config files to `tsconfig.node.json`'s `include`.

`.prettierrc.json`:
```json
{ "singleQuote": true, "printWidth": 100, "trailingComma": "all" }
```

`.prettierignore`:
```
dist
dev-dist
coverage
playwright-report
test-results
package-lock.json
public
*.md
```

- [ ] **Step 6: Verify the scaffold**

Run: `npm run format && npm run lint && npm run typecheck && npm test && npm run build`
Expected: all succeed; `dist/index.html` exists.

- [ ] **Step 7: Commit**

```bash
git add .nvmrc .npmrc package.json package-lock.json tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts vitest.config.ts tests/setup.ts tests/smoke.test.ts eslint.config.js .prettierrc.json .prettierignore index.html src/main.tsx src/app/App.tsx src/vite-env.d.ts
git commit -m "chore: scaffold Vite + React + TypeScript with Vitest, ESLint and Prettier"
```

---

### Task 2: App config, base path, manifest, CSP (TDD)

**Files:**
- Create: `src/config/app.config.ts`, `src/config/base.ts`, `src/config/manifest.ts`, `src/config/csp.ts`, `src/config/html.ts`
- Test: `tests/config/base.test.ts`, `tests/config/manifest.test.ts`, `tests/config/csp.test.ts`, `tests/config/html.test.ts`
- Delete: `tests/smoke.test.ts`

- [ ] **Step 1: Write failing tests**

`tests/config/html.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { appConfig } from '../../src/config/app.config';
import { fillHtmlPlaceholders } from '../../src/config/html';

describe('fillHtmlPlaceholders', () => {
  it('fills index.html placeholders from the single app config', () => {
    const html = fillHtmlPlaceholders(
      '<title>%APP_NAME%</title><meta content="%APP_SHORT_NAME%"><meta content="%APP_DESCRIPTION%"><meta content="%THEME_COLOR%">',
    );
    expect(html).toBe(
      `<title>${appConfig.name}</title><meta content="${appConfig.shortName}"><meta content="${appConfig.description}"><meta content="${appConfig.colors.theme}">`,
    );
  });

  it('escapes values for HTML attributes', () => {
    expect(fillHtmlPlaceholders('<meta content="%APP_NAME%">', { '%APP_NAME%': 'A "B" <C> & D' })).toBe(
      '<meta content="A &quot;B&quot; &lt;C&gt; &amp; D">',
    );
  });

  it('fails the build on an unknown placeholder', () => {
    expect(() => fillHtmlPlaceholders('<title>%APP_TITEL%</title>')).toThrow(/%APP_TITEL%/);
  });
});
```

`tests/config/base.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { normalizeBase } from '../../src/config/base';

describe('normalizeBase', () => {
  it.each([
    [undefined, '/'],
    ['', '/'],
    ['/', '/'],
    ['//', '/'],
    ['czytanie', '/czytanie/'],
    ['/czytanie', '/czytanie/'],
    ['/czytanie/', '/czytanie/'],
    [' /czytanie ', '/czytanie/'],
    ['/a/b', '/a/b/'],
  ])('normalizeBase(%j) returns %j', (input, expected) => {
    expect(normalizeBase(input)).toBe(expected);
  });
});
```

`tests/config/manifest.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { createManifest } from '../../src/config/manifest';
import { appConfig } from '../../src/config/app.config';

describe('createManifest', () => {
  const manifest = createManifest('/czytanie/');

  it('scopes the app to the deploy base path', () => {
    expect(manifest.id).toBe('/czytanie/');
    expect(manifest.start_url).toBe('/czytanie/');
    expect(manifest.scope).toBe('/czytanie/');
  });

  it('is a Polish, landscape, chrome-less app', () => {
    expect(manifest.lang).toBe('pl');
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
  });

  it('takes names and colours from the single app config', () => {
    expect(manifest.name).toBe(appConfig.name);
    expect(manifest.short_name).toBe(appConfig.shortName);
    expect(manifest.theme_color).toBe(appConfig.colors.theme);
    expect(manifest.background_color).toBe(appConfig.colors.background);
  });

  it('declares installable icons, including a maskable one', () => {
    const icons = manifest.icons ?? [];
    const sizes = icons.map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    for (const icon of icons) expect(icon.src.startsWith('/')).toBe(false);
  });
});
```

`tests/config/csp.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../../src/config/csp';

describe('CONTENT_SECURITY_POLICY', () => {
  const directives = new Map(
    CONTENT_SECURITY_POLICY.split(';').map((part) => {
      const [name = '', ...values] = part.trim().split(/\s+/);
      return [name, values] as const;
    }),
  );

  it('only allows same-origin network access (SPEC §9: no external requests)', () => {
    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('connect-src')).toEqual(["'self'"]);
    expect(directives.get('script-src')).toEqual(["'self'"]);
    expect(directives.get('font-src')).toEqual(["'self'"]);
  });

  it('never allows remote hosts anywhere', () => {
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/https?:|\*/);
  });
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/config`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement**

`src/config/app.config.ts`:
```ts
/**
 * The single place to rename the app or the mascot and to change the brand colours
 * (SPEC.md: "Nazwa robocza i maskotka są do zmiany w jednym pliku konfiguracyjnym").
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
```

`src/config/base.ts`:
```ts
/**
 * Normalises a deploy base path to the form Vite expects: "/" or "/segment/".
 * Accepts e.g. undefined, "", "/", "czytanie", "/czytanie", "/czytanie/" (GitHub's
 * actions/configure-pages reports "/repo" for project sites and "" for custom domains).
 */
export function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}
```

`src/config/manifest.ts`:
```ts
import type { ManifestOptions } from 'vite-plugin-pwa';
import { appConfig } from './app.config';

/** Web App Manifest for the given (normalised) base path. Icon paths are relative to the manifest. */
export function createManifest(base: string): Partial<ManifestOptions> {
  return {
    id: base,
    name: appConfig.name,
    short_name: appConfig.shortName,
    description: appConfig.description,
    lang: 'pl',
    dir: 'ltr',
    start_url: base,
    scope: base,
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'landscape',
    background_color: appConfig.colors.background,
    theme_color: appConfig.colors.theme,
    categories: ['education', 'kids'],
    icons: [
      { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
```

`src/config/csp.ts`:
```ts
/**
 * Content-Security-Policy injected as a <meta> tag into the production build only
 * (the Vite dev server needs inline scripts for HMR). It enforces SPEC §9 "no external
 * network requests at runtime" in the browser itself. GitHub Pages cannot send response
 * headers, which is why this is a meta tag (frame-ancestors/report-uri do not work there).
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
```

`src/config/html.ts`:
```ts
import { appConfig } from './app.config';

/** index.html placeholders, filled at dev and build time from the single app config. */
export const HTML_PLACEHOLDERS: Readonly<Record<string, string>> = {
  '%APP_NAME%': appConfig.name,
  '%APP_SHORT_NAME%': appConfig.shortName,
  '%APP_DESCRIPTION%': appConfig.description,
  '%THEME_COLOR%': appConfig.colors.theme,
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function fillHtmlPlaceholders(
  html: string,
  values: Readonly<Record<string, string>> = HTML_PLACEHOLDERS,
): string {
  let result = html;
  for (const [placeholder, value] of Object.entries(values)) {
    result = result.replaceAll(placeholder, escapeHtml(value));
  }
  const leftover = /%(?:APP_[A-Z_]+|THEME_COLOR)%/.exec(result);
  if (leftover) throw new Error(`index.html: unknown placeholder ${leftover[0]}`);
  return result;
}
```

- [ ] **Step 4: Run tests**

Run: `git rm -q tests/smoke.test.ts && npx vitest run`
Expected: PASS (all config tests).

- [ ] **Step 5: Commit**

```bash
git add src/config/app.config.ts src/config/base.ts src/config/manifest.ts src/config/csp.ts src/config/html.ts tests/config/base.test.ts tests/config/manifest.test.ts tests/config/csp.test.ts tests/config/html.test.ts
git commit -m "feat: add single app config, base-path normaliser, manifest, CSP and HTML placeholders"
```

---

### Task 3: PWA (service worker, icons, head tags, CSP injection, update status)

**Files:**
- Create: `public/icon.svg`, `pwa-assets.config.ts`, generated `public/pwa-64x64.png`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/maskable-icon-512x512.png`, `public/apple-touch-icon-180x180.png`, `public/favicon.ico`, `src/pwa/pwaStatus.ts`, `src/pwa/PwaProvider.tsx`
- Modify: `vite.config.ts`, `index.html`, `src/main.tsx`
- Test: `tests/pwa/pwaStatus.test.tsx`

- [ ] **Step 1: Icon source**

`public/icon.svg` (owl head on a warm yellow full-bleed square; the face stays inside the 80% maskable safe zone):
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#FFD166"/>
  <g transform="translate(256 280)">
    <path d="M-118 -92 L-146 -178 L-56 -128 Z" fill="#7A4E2D"/>
    <path d="M118 -92 L146 -178 L56 -128 Z" fill="#7A4E2D"/>
    <ellipse cx="0" cy="0" rx="150" ry="138" fill="#8B5E3C"/>
    <ellipse cx="0" cy="62" rx="92" ry="68" fill="#F3D9B1"/>
    <circle cx="-58" cy="-28" r="54" fill="#FFFFFF"/>
    <circle cx="58" cy="-28" r="54" fill="#FFFFFF"/>
    <circle cx="-50" cy="-22" r="25" fill="#1B1B3A"/>
    <circle cx="50" cy="-22" r="25" fill="#1B1B3A"/>
    <circle cx="-42" cy="-32" r="8" fill="#FFFFFF"/>
    <circle cx="58" cy="-32" r="8" fill="#FFFFFF"/>
    <path d="M-18 14 L18 14 L0 46 Z" fill="#F4A340"/>
  </g>
</svg>
```

`pwa-assets.config.ts`:
```ts
import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    transparent: { ...preset.transparent, padding: 0 },
    maskable: { ...preset.maskable, padding: 0 },
    apple: { ...preset.apple, padding: 0 },
  },
  images: ['public/icon.svg'],
});
```

Run: `npm run icons && ls public`
Expected: `apple-touch-icon-180x180.png favicon.ico icon.svg maskable-icon-512x512.png pwa-192x192.png pwa-512x512.png pwa-64x64.png`.

- [ ] **Step 2: Final `index.html` head**

```html
<!doctype html>
<html lang="pl">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
    />
    <title>%APP_NAME%</title>
    <meta name="description" content="%APP_DESCRIPTION%" />
    <meta name="theme-color" content="%THEME_COLOR%" />
    <meta name="color-scheme" content="light" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="%APP_SHORT_NAME%" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="format-detection" content="telephone=no" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" href="/icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```
(Vite rewrites these absolute `/…` URLs to include `base` at build time. Task 7 verifies the paths. The `%…%` placeholders are filled from `src/config/app.config.ts` by the `appConfigHtmlPlugin` below, so the name, short name, description and theme colour live in one file, as SPEC requires.)

- [ ] **Step 3: `vite.config.ts` with PWA, base path, constants, CSP**

```ts
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { normalizeBase } from './src/config/base';
import { createManifest } from './src/config/manifest';
import { CONTENT_SECURITY_POLICY } from './src/config/csp';
import { fillHtmlPlaceholders } from './src/config/html';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
const base = normalizeBase(process.env.BASE_PATH);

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
        if (!html.includes(anchor)) throw new Error(`CSP plugin: "${anchor}" not found in index.html`);
        return html.replace(
          anchor,
          `${anchor}\n    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
        );
      },
    },
  };
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_SHA__: JSON.stringify((process.env.GITHUB_SHA ?? 'local').slice(0, 7)),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    appConfigHtmlPlugin(),
    cspMetaPlugin(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: createManifest(base),
      // globPatterns below is the single source of the precache list. includeAssets /
      // includeManifestIcons would add the same icons a second time (the plugin does not
      // de-duplicate them against globPatterns).
      includeManifestIcons: false,
      workbox: {
        // Workbox's default is only js/wasm/css/html. The plugin itself adds manifest.webmanifest,
        // so "webmanifest" is deliberately not listed here.
        // Etap 3 adds mp3 (and must raise maximumFileSizeToCacheInBytes for files > 2 MiB).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  // `host: true` exposes the server on the LAN; *.trycloudflare.com lets a cloudflared quick
  // tunnel (temporary HTTPS for testing on a real iPad, see README) reach the server.
  server: { host: true, allowedHosts: ['.trycloudflare.com'] },
  preview: { host: true, allowedHosts: ['.trycloudflare.com'] },
});
```

- [ ] **Step 4: Write the failing PWA-status test**

`tests/pwa/pwaStatus.test.tsx`:
```tsx
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PwaStatusContext, usePwaStatus, type PwaStatus } from '../../src/pwa/pwaStatus';

function Probe() {
  const status = usePwaStatus();
  return <p data-testid="probe">{`${status.offlineReady}/${status.needRefresh}`}</p>;
}

describe('usePwaStatus', () => {
  it('defaults to "nothing known yet" outside a provider', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('false/false');
  });

  it('reads the provided status', () => {
    const value: PwaStatus = {
      offlineReady: true,
      needRefresh: true,
      applyUpdate: () => Promise.resolve(),
      checkForUpdate: () => Promise.resolve(),
    };
    render(
      <PwaStatusContext.Provider value={value}>
        <Probe />
      </PwaStatusContext.Provider>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('true/true');
  });
});
```
Run: `npx vitest run tests/pwa` → FAIL (module missing).

- [ ] **Step 5: Implement status context and provider**

`src/pwa/pwaStatus.ts`:
```ts
import { createContext, useContext } from 'react';

export interface PwaStatus {
  /** True right after the first install: the app shell is cached and will open offline. */
  offlineReady: boolean;
  /** A new version is downloaded and waiting. Apply it from the parent screen only (SPEC §9). */
  needRefresh: boolean;
  applyUpdate: () => Promise<void>;
  checkForUpdate: () => Promise<void>;
}

export const PwaStatusContext = createContext<PwaStatus>({
  offlineReady: false,
  needRefresh: false,
  applyUpdate: () => Promise.resolve(),
  checkForUpdate: () => Promise.resolve(),
});

export function usePwaStatus(): PwaStatus {
  return useContext(PwaStatusContext);
}
```

`src/pwa/PwaProvider.tsx`:
```tsx
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { PwaStatusContext, type PwaStatus } from './pwaStatus';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registers the service worker in "prompt" mode: a new version is downloaded in the
 * background but activated only when the parent presses "install update".
 * The tablet app may stay open for days, so we also check hourly and when it becomes visible.
 */
export function PwaProvider({ children }: { children: ReactNode }) {
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration;
    },
  });

  const checkForUpdate = useCallback(async () => {
    const registration = registrationRef.current;
    if (!registration || !navigator.onLine) return;
    try {
      await registration.update();
    } catch {
      // Offline or server hiccup: the next check will retry.
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => void checkForUpdate(), UPDATE_CHECK_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkForUpdate();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [checkForUpdate]);

  const value = useMemo<PwaStatus>(
    () => ({
      offlineReady,
      needRefresh,
      applyUpdate: () => updateServiceWorker(true),
      checkForUpdate,
    }),
    [offlineReady, needRefresh, updateServiceWorker, checkForUpdate],
  );

  return <PwaStatusContext.Provider value={value}>{children}</PwaStatusContext.Provider>;
}
```

Wrap the app in `src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { PwaProvider } from './pwa/PwaProvider';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <PwaProvider>
      <App />
    </PwaProvider>
  </StrictMode>,
);
```

- [ ] **Step 6: Verify**

Run: `npx vitest run && BASE_PATH=/czytanie/ npm run build && ls dist && grep -o 'Content-Security-Policy' dist/index.html && grep -o 'href="/czytanie/[^"]*"' dist/index.html && cat dist/manifest.webmanifest`
Expected: tests pass; `dist/sw.js` and `dist/manifest.webmanifest` exist; the CSP meta is present; every `href` starts with `/czytanie/`; the manifest has `"start_url":"/czytanie/"` and `"scope":"/czytanie/"`.

- [ ] **Step 7: Commit**

```bash
git add public/icon.svg public/pwa-64x64.png public/pwa-192x192.png public/pwa-512x512.png public/maskable-icon-512x512.png public/apple-touch-icon-180x180.png public/favicon.ico pwa-assets.config.ts vite.config.ts index.html src/main.tsx src/pwa/pwaStatus.ts src/pwa/PwaProvider.tsx tests/pwa/pwaStatus.test.tsx
git commit -m "feat: make the app an installable offline PWA with prompt-mode updates"
```

---

### Task 4: Platform guards (TDD)

**Files:**
- Create: `src/platform/platform.ts`, `src/platform/gestures.ts`, `src/platform/display.ts`, `src/platform/orientation.ts`, `src/platform/storage.ts`
- Test: `tests/platform/platform.test.ts`, `tests/platform/gestures.test.ts`, `tests/platform/display.test.ts`, `tests/platform/orientation.test.ts`, `tests/platform/storage.test.ts`

- [ ] **Step 1: Write failing tests**

`tests/platform/platform.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { detectPlatform } from '../../src/platform/platform';

const UA = {
  androidTablet:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  iPadDefault:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
  iPadMobile:
    'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
};

describe('detectPlatform', () => {
  it('recognises Android tablets', () => {
    expect(detectPlatform({ userAgent: UA.androidTablet, maxTouchPoints: 10 })).toBe('android');
  });

  it('recognises iPadOS even though Safari sends a Mac user agent by default', () => {
    expect(detectPlatform({ userAgent: UA.iPadDefault, maxTouchPoints: 5 })).toBe('ios');
    expect(detectPlatform({ userAgent: UA.iPadMobile, maxTouchPoints: 5 })).toBe('ios');
  });

  it('treats a Mac without multi-touch and other systems as "other"', () => {
    expect(detectPlatform({ userAgent: UA.iPadDefault, maxTouchPoints: 0 })).toBe('other');
    expect(detectPlatform({ userAgent: UA.windows, maxTouchPoints: 0 })).toBe('other');
  });
});
```

`tests/platform/gestures.test.ts`:
```ts
import { afterEach, describe, expect, it } from 'vitest';
import { installGestureGuards } from '../../src/platform/gestures';

function dispatch(target: EventTarget, type: string, extra: Record<string, unknown> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries(extra)) {
    Object.defineProperty(event, key, { value });
  }
  target.dispatchEvent(event);
  return event;
}

describe('installGestureGuards', () => {
  let uninstall: (() => void) | undefined;
  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    document.body.innerHTML = '';
  });

  it('blocks Safari pinch gestures', () => {
    uninstall = installGestureGuards(document);
    expect(dispatch(document.body, 'gesturestart').defaultPrevented).toBe(true);
    expect(dispatch(document.body, 'gesturechange').defaultPrevented).toBe(true);
  });

  it('blocks multi-touch moves but keeps single-finger moves', () => {
    uninstall = installGestureGuards(document);
    expect(dispatch(document.body, 'touchmove', { touches: [{}, {}] }).defaultPrevented).toBe(true);
    expect(dispatch(document.body, 'touchmove', { touches: [{}] }).defaultPrevented).toBe(false);
  });

  it('blocks long-press menu, selection, drag and double-tap zoom outside editable fields', () => {
    uninstall = installGestureGuards(document);
    const div = document.createElement('div');
    document.body.append(div);
    expect(dispatch(div, 'contextmenu').defaultPrevented).toBe(true);
    expect(dispatch(div, 'selectstart').defaultPrevented).toBe(true);
    expect(dispatch(div, 'dragstart').defaultPrevented).toBe(true);
    expect(dispatch(div, 'dblclick').defaultPrevented).toBe(true);
  });

  it('keeps native behaviour inside inputs so the parent can type and paste', () => {
    uninstall = installGestureGuards(document);
    const input = document.createElement('input');
    document.body.append(input);
    expect(dispatch(input, 'contextmenu').defaultPrevented).toBe(false);
    expect(dispatch(input, 'selectstart').defaultPrevented).toBe(false);
  });

  it('removes every listener on uninstall', () => {
    installGestureGuards(document)();
    expect(dispatch(document.body, 'gesturestart').defaultPrevented).toBe(false);
    expect(dispatch(document.body, 'contextmenu').defaultPrevented).toBe(false);
  });
});
```

`tests/platform/display.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { enterFullscreen, getDisplayMode, isStandalone } from '../../src/platform/display';

const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';

interface FakeWindowOptions {
  matching?: string[];
  standalone?: boolean;
  userAgent?: string;
  maxTouchPoints?: number;
}

function fakeWindow({ matching = [], standalone, userAgent = ANDROID_UA, maxTouchPoints = 10 }: FakeWindowOptions = {}): Window {
  return {
    matchMedia: (query: string) => ({ matches: matching.includes(query) }),
    navigator: { standalone, userAgent, maxTouchPoints },
  } as unknown as Window;
}

function fakeDocument(element: Record<string, unknown> = {}, fullscreenElement: Element | null = null): Document {
  return { documentElement: element, fullscreenElement } as unknown as Document;
}

describe('getDisplayMode / isStandalone', () => {
  it('detects installed apps via display-mode standalone', () => {
    expect(getDisplayMode(fakeWindow({ matching: ['(display-mode: standalone)'] }), fakeDocument())).toBe('standalone');
  });

  it('detects installed apps whose manifest says display "fullscreen" (Android WebAPK, iOS)', () => {
    expect(getDisplayMode(fakeWindow({ matching: ['(display-mode: fullscreen)'] }), fakeDocument())).toBe('fullscreen');
  });

  it('does not mistake a browser tab in Fullscreen API mode for an installed app', () => {
    const doc = fakeDocument({}, {} as Element);
    expect(getDisplayMode(fakeWindow({ matching: ['(display-mode: fullscreen)'] }), doc)).toBe('browser');
  });

  it('detects iOS home-screen apps via navigator.standalone', () => {
    expect(isStandalone(fakeWindow({ standalone: true }), fakeDocument())).toBe(true);
  });

  it('is false in a normal browser tab or without matchMedia', () => {
    expect(isStandalone(fakeWindow(), fakeDocument())).toBe(false);
    expect(isStandalone({ navigator: {} } as unknown as Window, fakeDocument())).toBe(false);
  });
});

describe('enterFullscreen', () => {
  it('does nothing in an installed app', async () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const win = fakeWindow({ matching: ['(display-mode: fullscreen)'] });
    await expect(enterFullscreen(fakeDocument({ requestFullscreen }), win)).resolves.toBe(true);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it('never requests fullscreen on iPad (unremovable exit button, swipe-to-exit, status bar stays)', async () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const win = fakeWindow({ userAgent: IPAD_UA, maxTouchPoints: 5 });
    await expect(enterFullscreen(fakeDocument({ requestFullscreen }), win)).resolves.toBe(false);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it('requests fullscreen on Android synchronously (inside the user gesture)', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve());
    void enterFullscreen(fakeDocument({ requestFullscreen }), fakeWindow());
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('falls back to the webkit-prefixed API', async () => {
    const webkitRequestFullscreen = vi.fn();
    await expect(enterFullscreen(fakeDocument({ webkitRequestFullscreen }), fakeWindow())).resolves.toBe(true);
    expect(webkitRequestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('resolves false instead of throwing when refused or unsupported', async () => {
    const requestFullscreen = vi.fn(() => Promise.reject(new Error('denied')));
    await expect(enterFullscreen(fakeDocument({ requestFullscreen }), fakeWindow())).resolves.toBe(false);
    await expect(enterFullscreen(fakeDocument({}), fakeWindow())).resolves.toBe(false);
  });
});
```

`tests/platform/orientation.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { tryLockLandscape } from '../../src/platform/orientation';

const withOrientation = (orientation: unknown) => ({ screen: { orientation } }) as unknown as Window;

describe('tryLockLandscape', () => {
  it('locks to landscape when supported', async () => {
    const lock = vi.fn(() => Promise.resolve());
    await expect(tryLockLandscape(withOrientation({ lock }))).resolves.toBe(true);
    expect(lock).toHaveBeenCalledWith('landscape');
  });

  it('returns false when the lock is rejected (e.g. not fullscreen)', async () => {
    const lock = vi.fn(() => Promise.reject(new Error('NotSupportedError')));
    await expect(tryLockLandscape(withOrientation({ lock }))).resolves.toBe(false);
  });

  it('returns false when the API is missing (iOS)', async () => {
    await expect(tryLockLandscape(withOrientation({}))).resolves.toBe(false);
    await expect(tryLockLandscape({ screen: {} } as unknown as Window)).resolves.toBe(false);
  });
});
```

`tests/platform/storage.test.ts`:
```ts
import { describe, expect, it, vi } from 'vitest';
import { getStorageInfo, requestPersistentStorage } from '../../src/platform/storage';

const nav = (storage: unknown) => ({ storage }) as unknown as Navigator;

describe('requestPersistentStorage', () => {
  it('reports granted / denied', async () => {
    await expect(requestPersistentStorage(nav({ persist: vi.fn(() => Promise.resolve(true)) }))).resolves.toBe('granted');
    await expect(requestPersistentStorage(nav({ persist: vi.fn(() => Promise.resolve(false)) }))).resolves.toBe('denied');
  });

  it('reports unsupported without the Storage API', async () => {
    await expect(requestPersistentStorage(nav(undefined))).resolves.toBe('unsupported');
  });

  it('treats a thrown error as denied', async () => {
    await expect(requestPersistentStorage(nav({ persist: vi.fn(() => Promise.reject(new Error('x'))) }))).resolves.toBe('denied');
  });
});

describe('getStorageInfo', () => {
  it('collects persisted flag and usage estimate', async () => {
    const info = await getStorageInfo(
      nav({
        persisted: () => Promise.resolve(true),
        estimate: () => Promise.resolve({ usage: 1024, quota: 2048 }),
      }),
    );
    expect(info).toEqual({ persisted: true, usageBytes: 1024, quotaBytes: 2048 });
  });

  it('returns nulls when the API is missing', async () => {
    await expect(getStorageInfo(nav(undefined))).resolves.toEqual({
      persisted: null,
      usageBytes: null,
      quotaBytes: null,
    });
  });
});
```

Run: `npx vitest run tests/platform` → FAIL (modules missing).

- [ ] **Step 2: Implement**

`src/platform/platform.ts`:
```ts
export type Platform = 'ios' | 'android' | 'other';

/**
 * Coarse platform detection, ONLY for behaviour that must differ per platform (e.g. never
 * requesting fullscreen on iPad). Feature-detect APIs instead wherever possible.
 * iPadOS Safari sends a Mac user agent by default, so a Mac UA with multi-touch is iPadOS.
 * Do not parse OS versions: Safari 26+ reports a frozen version.
 */
export function detectPlatform(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator,
): Platform {
  const ua = nav.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && nav.maxTouchPoints > 1) return 'ios';
  return 'other';
}
```

`src/platform/gestures.ts`:
```ts
const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

function isEditable(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EDITABLE_SELECTOR) !== null;
}

/**
 * Blocks browser gestures a small child triggers by accident: pinch-zoom (Safari gesture*
 * events and multi-touch moves; iOS ignores user-scalable=no in Safari tabs), double-tap zoom,
 * the long-press menu, text selection and native image drag.
 * Editable fields keep native behaviour so the parent can type and paste.
 * CSS does the rest (touch-action, user-select, -webkit-touch-callout, overscroll-behavior).
 * Returns a cleanup function.
 */
export function installGestureGuards(doc: Document = document): () => void {
  const preventAlways = (event: Event) => event.preventDefault();
  const preventOutsideEditable = (event: Event) => {
    if (!isEditable(event.target)) event.preventDefault();
  };
  const preventMultiTouch = (event: Event) => {
    if ((event as TouchEvent).touches.length > 1) event.preventDefault();
  };

  const listeners: ReadonlyArray<readonly [string, (event: Event) => void]> = [
    ['gesturestart', preventAlways],
    ['gesturechange', preventAlways],
    ['gestureend', preventAlways],
    ['touchmove', preventMultiTouch],
    ['contextmenu', preventOutsideEditable],
    ['selectstart', preventOutsideEditable],
    ['dragstart', preventOutsideEditable],
    ['dblclick', preventOutsideEditable],
  ];
  const options: AddEventListenerOptions = { passive: false };

  for (const [type, listener] of listeners) doc.addEventListener(type, listener, options);
  return () => {
    for (const [type, listener] of listeners) doc.removeEventListener(type, listener, options);
  };
}
```

`src/platform/display.ts`:
```ts
import { detectPlatform } from './platform';

type StandaloneNavigator = Navigator & { standalone?: boolean };
type WebkitFullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type WebkitFullscreenDocument = Document & { webkitFullscreenElement?: Element | null };

/** How the app runs: installed from the home screen (standalone / fullscreen) or in a browser tab. */
export type DisplayMode = 'standalone' | 'fullscreen' | 'browser';

export function isFullscreen(doc: Document = document): boolean {
  const d = doc as WebkitFullscreenDocument;
  return (d.fullscreenElement ?? d.webkitFullscreenElement ?? null) !== null;
}

/**
 * With manifest display "fullscreen", installed apps match (display-mode: fullscreen), not
 * standalone, on Android (WebAPK) and on iOS (WebKit bug 264218). A Chrome tab in Fullscreen
 * API mode matches it too, which is why an active fullscreen element means "browser".
 */
export function getDisplayMode(win: Window = window, doc: Document = document): DisplayMode {
  const matches = (query: string) =>
    typeof win.matchMedia === 'function' && win.matchMedia(query).matches;
  if ((win.navigator as StandaloneNavigator).standalone === true) return 'standalone';
  if (matches('(display-mode: standalone)')) return 'standalone';
  if (matches('(display-mode: fullscreen)') && !isFullscreen(doc)) return 'fullscreen';
  return 'browser';
}

/** True when running as an installed (home-screen) app rather than a browser tab. */
export function isStandalone(win: Window = window, doc: Document = document): boolean {
  return getDisplayMode(win, doc) !== 'browser';
}

/**
 * Android browser tabs only. Installed apps are already chrome-less. On iPad the Fullscreen API
 * adds an exit button that cannot be hidden, exits on a downward swipe and keeps the status bar,
 * so it is never requested there. Call synchronously from a click handler, as the LAST
 * activation-consuming call of that handler (Safari 27.3+ consumes user activation here).
 * Never throws; resolves true when the page is installed or fullscreen afterwards.
 */
export async function enterFullscreen(doc: Document = document, win: Window = window): Promise<boolean> {
  if (isStandalone(win, doc) || isFullscreen(doc)) return true;
  if (detectPlatform(win.navigator) !== 'android') return false;
  const element = doc.documentElement as WebkitFullscreenElement;
  try {
    if (typeof element.requestFullscreen === 'function') {
      await element.requestFullscreen({ navigationUI: 'hide' });
      return true;
    }
    if (typeof element.webkitRequestFullscreen === 'function') {
      element.webkitRequestFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
```

`src/platform/orientation.ts`:
```ts
type LockableOrientation = { lock?: (orientation: 'landscape') => Promise<void> };

/**
 * Best effort: works on Android Chrome only when fullscreen or installed with display
 * "fullscreen", and Android 16+ tablets may still rotate after lock() resolves. iOS/iPadOS has
 * no lock() at all (calling it would throw, hence the typeof check). The portrait overlay
 * (RotateOverlay) is therefore always present.
 */
export async function tryLockLandscape(win: Window = window): Promise<boolean> {
  const orientation = win.screen?.orientation as LockableOrientation | undefined;
  if (typeof orientation?.lock !== 'function') return false;
  try {
    await orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}
```

`src/platform/storage.ts`:
```ts
export type PersistResult = 'granted' | 'denied' | 'unsupported';

export interface StorageInfo {
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

/** Asks the browser not to evict our IndexedDB data (progress, the parent's recordings). */
export async function requestPersistentStorage(nav: Navigator = navigator): Promise<PersistResult> {
  const storage = nav.storage as StorageManager | undefined;
  if (!storage || typeof storage.persist !== 'function') return 'unsupported';
  try {
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getStorageInfo(nav: Navigator = navigator): Promise<StorageInfo> {
  const storage = nav.storage as StorageManager | undefined;
  const info: StorageInfo = { persisted: null, usageBytes: null, quotaBytes: null };
  if (!storage) return info;
  try {
    if (typeof storage.persisted === 'function') info.persisted = await storage.persisted();
  } catch {
    // leave null
  }
  try {
    if (typeof storage.estimate === 'function') {
      const estimate = await storage.estimate();
      info.usageBytes = estimate.usage ?? null;
      info.quotaBytes = estimate.quota ?? null;
    }
  } catch {
    // leave null
  }
  return info;
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run tests/platform && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/platform/platform.ts src/platform/gestures.ts src/platform/display.ts src/platform/orientation.ts src/platform/storage.ts tests/platform/platform.test.ts tests/platform/gestures.test.ts tests/platform/display.test.ts tests/platform/orientation.test.ts tests/platform/storage.test.ts
git commit -m "feat: add platform detection, gesture guards, display mode, orientation and storage helpers"
```

---

### Task 5: Audio unlock (TDD)

**Files:**
- Create: `src/audio/audioContext.ts`, `src/audio/chime.ts`
- Test: `tests/audio/audioContext.test.ts`, `tests/audio/fakeAudioContext.ts`

- [ ] **Step 1: Test double and failing tests**

`tests/audio/fakeAudioContext.ts`:
```ts
import { vi } from 'vitest';

/** Minimal Web Audio stand-in: records calls and lets tests drive `state`. */
export class FakeAudioContext extends EventTarget {
  static instances: FakeAudioContext[] = [];
  state: string = 'suspended';
  readonly sampleRate = 44100;
  readonly currentTime = 0;
  readonly destination = {};
  readonly startedSources: unknown[] = [];

  constructor() {
    super();
    FakeAudioContext.instances.push(this);
  }

  resume = vi.fn(() => {
    this.setState('running');
    return Promise.resolve();
  });

  createBuffer = vi.fn(() => ({}));

  createBufferSource = vi.fn(() => {
    const source = { buffer: null as unknown, connect: vi.fn(), start: vi.fn(() => this.startedSources.push(source)) };
    return source;
  });

  createOscillator = vi.fn(() => ({
    type: 'sine',
    frequency: { value: 0 },
    connect: vi.fn((node: unknown) => node),
    start: vi.fn(),
    stop: vi.fn(),
  }));

  createGain = vi.fn(() => ({
    gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn((node: unknown) => node),
  }));

  setState(state: string): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

export function fakeAudioWindow(audioSession?: { type: string }): Window {
  return {
    AudioContext: FakeAudioContext,
    navigator: { audioSession },
  } as unknown as Window;
}
```

`tests/audio/audioContext.test.ts`:
```ts
import { beforeEach, describe, expect, it } from 'vitest';
import {
  __resetAudioForTests,
  getAudioState,
  installAudioAutoResume,
  subscribeAudioState,
  unlockAudio,
} from '../../src/audio/audioContext';
import { playChime } from '../../src/audio/chime';
import { FakeAudioContext, fakeAudioWindow } from './fakeAudioContext';

beforeEach(() => {
  __resetAudioForTests();
  FakeAudioContext.instances = [];
});

describe('unlockAudio', () => {
  it('creates one context, plays a silent buffer and resumes it', async () => {
    const win = fakeAudioWindow();
    await expect(unlockAudio(win)).resolves.toBe('running');
    await unlockAudio(win);
    expect(FakeAudioContext.instances).toHaveLength(1);
    const ctx = FakeAudioContext.instances[0]!;
    expect(ctx.startedSources.length).toBeGreaterThanOrEqual(1);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(getAudioState()).toBe('running');
  });

  it('calls resume() synchronously, before any await (user activation)', () => {
    void unlockAudio(fakeAudioWindow());
    expect(FakeAudioContext.instances[0]!.resume).toHaveBeenCalledTimes(1);
  });

  it('asks iOS to treat our sound as playback (plays when the device is silenced)', async () => {
    const audioSession = { type: 'auto' };
    await unlockAudio(fakeAudioWindow(audioSession));
    expect(audioSession.type).toBe('playback');
  });

  it('reports unsupported when Web Audio is missing', async () => {
    await expect(unlockAudio({ navigator: {} } as unknown as Window)).resolves.toBe('unsupported');
  });
});

describe('state subscription', () => {
  it('notifies listeners on creation and state changes', async () => {
    const seen: string[] = [];
    const unsubscribe = subscribeAudioState(() => seen.push(getAudioState()));
    await unlockAudio(fakeAudioWindow());
    FakeAudioContext.instances[0]!.setState('interrupted');
    unsubscribe();
    expect(seen).toContain('running');
    expect(seen.at(-1)).toBe('interrupted');
  });
});

describe('installAudioAutoResume', () => {
  it('resumes an interrupted context on the next tap and when the app becomes visible', async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await unlockAudio(fakeAudioWindow());
    const ctx = FakeAudioContext.instances[0]!;
    const uninstall = installAudioAutoResume(document);

    ctx.setState('interrupted');
    document.dispatchEvent(new Event('pointerup'));
    expect(ctx.resume).toHaveBeenCalledTimes(2);

    ctx.setState('suspended');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resume).toHaveBeenCalledTimes(3);

    uninstall();
    ctx.setState('suspended');
    document.dispatchEvent(new Event('pointerup'));
    expect(ctx.resume).toHaveBeenCalledTimes(3);
  });
});

describe('playChime', () => {
  it('plays only when the context is running', async () => {
    expect(playChime()).toBe(false);
    await unlockAudio(fakeAudioWindow());
    expect(playChime()).toBe(true);
    expect(FakeAudioContext.instances[0]!.createOscillator).toHaveBeenCalledTimes(2);
  });
});
```
(The test pins `document.visibilityState` to `'visible'` so the visibilitychange branch runs regardless of jsdom's `pretendToBeVisual` setting.)

Run: `npx vitest run tests/audio` → FAIL.

- [ ] **Step 2: Implement**

`src/audio/audioContext.ts`:
```ts
import { useSyncExternalStore } from 'react';

export type AudioState = 'suspended' | 'running' | 'interrupted' | 'closed' | 'unsupported';

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext;
type AudioWindow = Window & {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
};
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

let context: AudioContext | null = null;
let unsupported = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Returns the app's single AudioContext, creating it on first use (null without Web Audio). */
export function getAudioContext(win: Window = window): AudioContext | null {
  if (context) return context;
  const audioWindow = win as AudioWindow;
  const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  if (!Ctor) {
    unsupported = true;
    return null;
  }
  context = new Ctor({ latencyHint: 'interactive' });
  context.addEventListener('statechange', emit);
  emit();
  return context;
}

export function getAudioState(): AudioState {
  if (context) return context.state as AudioState;
  return unsupported ? 'unsupported' : 'suspended';
}

export function subscribeAudioState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: current AudioContext state, re-rendering on changes. */
export function useAudioState(): AudioState {
  return useSyncExternalStore(subscribeAudioState, getAudioState, getAudioState);
}

/**
 * Ask iOS/iPadOS Safari to treat our sound as media playback, so it is audible even when the
 * device is in silent mode. No-op where the Audio Session API does not exist.
 */
function configureAudioSession(nav: Navigator): void {
  const session = (nav as AudioSessionNavigator).audioSession;
  if (!session || session.type === 'playback') return;
  try {
    session.type = 'playback';
  } catch {
    // Unsupported value: keep the default.
  }
}

/**
 * Unlocks audio output. MUST be called synchronously inside a click/pointerup handler:
 * resume() and the silent buffer start before the first await.
 */
export function unlockAudio(win: Window = window): Promise<AudioState> {
  configureAudioSession(win.navigator);
  const ctx = getAudioContext(win);
  if (!ctx) return Promise.resolve('unsupported');
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  source.connect(ctx.destination);
  source.start(0);
  if (ctx.state === 'running') return Promise.resolve('running');
  return ctx.resume().then(
    () => getAudioState(),
    () => getAudioState(),
  );
}

/**
 * iOS suspends or "interrupts" the context when the app goes to the background, during calls
 * or Siri. Resume it as soon as we are visible again and on the next tap.
 * Etap 3 (audio module) adds a watchdog for contexts stuck in "running" with a frozen
 * currentTime (WebKit 263627; suspend() + resume() restarts output, else recreate the context).
 */
export function installAudioAutoResume(doc: Document = document): () => void {
  const tryResume = () => {
    if (!context) return;
    const state = context.state as AudioState;
    if (state === 'suspended' || state === 'interrupted') {
      context.resume().catch(() => undefined);
    }
  };
  const onVisibilityChange = () => {
    if (doc.visibilityState === 'visible') tryResume();
  };
  doc.addEventListener('visibilitychange', onVisibilityChange);
  doc.addEventListener('pointerup', tryResume, true);
  doc.addEventListener('touchend', tryResume, true);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    doc.removeEventListener('pointerup', tryResume, true);
    doc.removeEventListener('touchend', tryResume, true);
  };
}

/** Test helper: forget the singleton. */
export function __resetAudioForTests(): void {
  context?.removeEventListener('statechange', emit);
  context = null;
  unsupported = false;
  listeners.clear();
}
```

`src/audio/chime.ts`:
```ts
import { getAudioContext } from './audioContext';

const NOTES_HZ = [659.25, 987.77]; // E5, B5: a soft "ding-ding"

/** Short synthesized chime that confirms sound works (no audio files are needed in Etap 1). */
export function playChime(): boolean {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return false;
  const master = ctx.createGain();
  master.gain.value = 0.25;
  master.connect(ctx.destination);
  NOTES_HZ.forEach((frequency, index) => {
    const start = ctx.currentTime + index * 0.12;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(1, start + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + 0.5);
  });
  return true;
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run tests/audio && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/audio/audioContext.ts src/audio/chime.ts tests/audio/audioContext.test.ts tests/audio/fakeAudioContext.ts
git commit -m "feat: unlock Web Audio on first tap and recover from iOS interruptions"
```

---

### Task 6: UI – strings, global styles, mascot, lock button, overlay, screens (TDD where there is logic)

**Files:**
- Create: `src/content/strings.pl.ts`, `src/app/fonts.css`, `src/app/global.css`, `src/app/App.module.css`, `src/ui/Mascot.tsx`, `src/ui/Mascot.module.css`, `src/ui/icons.tsx`, `src/app/ParentLockButton.tsx`, `src/app/ParentLockButton.module.css`, `src/app/RotateOverlay.tsx`, `src/app/RotateOverlay.module.css`, `src/screens/StartScreen.tsx`, `src/screens/StartScreen.module.css`, `src/screens/parent/ParentScreen.tsx`, `src/screens/parent/ParentScreen.module.css`
- Modify: `src/app/App.tsx`, `src/main.tsx`
- Test: `tests/app/ParentLockButton.test.tsx`, `tests/screens/StartScreen.test.tsx`, `tests/screens/ParentScreen.test.tsx`, `tests/app/App.test.tsx`

- [ ] **Step 1: Strings**

`src/content/strings.pl.ts`:
```ts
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
    /** Small line for the parent: on iPad the app cannot rotate itself. */
    parentHint: 'Ekran się nie obraca? Wyłącz blokadę orientacji w Centrum sterowania / szybkich ustawieniach.',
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
    update: 'Aktualizacja',
    updateAvailable: 'dostępna nowa wersja',
    upToDate: 'brak nowej wersji',
    installUpdate: 'Zainstaluj aktualizację',
    checkUpdate: 'Sprawdź aktualizacje',
    storage: 'Trwała pamięć',
    storageUsage: 'Zajęte miejsce',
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
      'iPad (Safari): Udostępnij → „Dodaj do ekranu początkowego”, zostaw włączone „Otwórz jako aplikację” → uruchom ikonę „Sówka”. Twórz tylko jedną ikonę i nie usuwaj jej: postęp i nagrania należą do tej ikony.',
      'Android (Chrome): menu ⋮ → „Zainstaluj aplikację” (nie „Dodaj skrót”).',
      'Test offline: uruchom zainstalowaną aplikację z internetem i poczekaj, aż „Działanie offline” pokaże „gotowe”. Potem zamknij ją, włącz tryb samolotowy i otwórz ponownie z ikony.',
      'Brak dźwięku? Podgłośnij tablet, sprawdź tryb cichy i dotknij ▶ na ekranie startowym.',
      'Żeby dziecko nie wyszło z aplikacji: iPad – Dostęp nadzorowany (Ustawienia → Dostępność; uruchom w poziomie i wyłącz „Ruch”, wtedy ekran się nie obraca); Android – blokada obrotu i Przypinanie aplikacji z PIN-em (Ustawienia → Bezpieczeństwo).',
    ],
  },
} as const;
```

- [ ] **Step 2: Fonts, global styles and app layout**

`src/app/fonts.css` (verify each `unicode-range` against `node_modules/@fontsource/andika/400.css` and `700.css` and copy it exactly from there if it differs; keep the latin-ext rule before the latin rule, as Fontsource does):
```css
/*
 * Andika (SIL, OFL-1.1): a literacy font with single-storey a and g. Self-hosted from
 * @fontsource/andika, latin + latin-ext subsets only: Polish needs both (Ó/ó are in latin,
 * Ą–Ż in latin-ext). The package's 400.css/700.css would also pull cyrillic and vietnamese
 * files into the service-worker precache. Curriculum strings must be NFC (precomposed ą, ę, ż):
 * no subset contains the combining ogonek or dot above.
 */
@font-face {
  font-family: 'Andika';
  font-style: normal;
  font-display: swap;
  font-weight: 400;
  src: url('@fontsource/andika/files/andika-latin-ext-400-normal.woff2') format('woff2');
  unicode-range:
    U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329,
    U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F,
    U+A720-A7FF;
}

@font-face {
  font-family: 'Andika';
  font-style: normal;
  font-display: swap;
  font-weight: 400;
  src: url('@fontsource/andika/files/andika-latin-400-normal.woff2') format('woff2');
  unicode-range:
    U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329,
    U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}

@font-face {
  font-family: 'Andika';
  font-style: normal;
  font-display: swap;
  font-weight: 700;
  src: url('@fontsource/andika/files/andika-latin-ext-700-normal.woff2') format('woff2');
  unicode-range:
    U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329,
    U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F,
    U+A720-A7FF;
}

@font-face {
  font-family: 'Andika';
  font-style: normal;
  font-display: swap;
  font-weight: 700;
  src: url('@fontsource/andika/files/andika-latin-700-normal.woff2') format('woff2');
  unicode-range:
    U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329,
    U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
```

`src/app/global.css`:
```css
:root {
  --color-bg: #fff7e6;
  --color-sky-top: #bfe3ff;
  --color-sky-bottom: #e8f6ff;
  --color-grass: #9ad97c;
  --color-grass-dark: #6fb85a;
  --color-ink: #1b1b3a;
  --color-primary: #ff8a3d;
  --color-primary-dark: #d9661a;
  --color-surface: #ffffff;
  --color-focus: #2e5e8c;
  --tap-min: 96px;
  --gap: 24px;
  --font-reading: 'Andika', system-ui, sans-serif;
  color-scheme: light;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  overscroll-behavior: none;
  background: var(--color-bg);
}

body {
  position: fixed;
  inset: 0;
  font-family: var(--font-reading);
  color: var(--color-ink);
  touch-action: manipulation;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

#root {
  height: 100%;
}

img,
svg {
  -webkit-user-drag: none;
}

input,
textarea,
select,
[contenteditable='true'] {
  -webkit-user-select: text;
  user-select: text;
  -webkit-touch-callout: default;
}

button {
  font: inherit;
  color: inherit;
  touch-action: manipulation;
  cursor: pointer;
}

:focus-visible {
  outline: 4px solid var(--color-focus);
  outline-offset: 4px;
}
```

`src/app/App.module.css`:
```css
.app {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
```

- [ ] **Step 3: Icons and mascot**

`src/ui/icons.tsx`:
```tsx
export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M8 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 8 4.5Z" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7 10V7a5 5 0 0 1 10 0v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h1Zm2 0h6V7a3 3 0 0 0-6 0v3Z" />
    </svg>
  );
}

export function TabletIcon() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect x="14" y="4" width="36" height="56" rx="6" fill="none" stroke="currentColor" strokeWidth="4" />
      <circle cx="32" cy="52" r="2.5" fill="currentColor" />
    </svg>
  );
}
```

`src/ui/Mascot.tsx`:
```tsx
import { appConfig } from '../config/app.config';
import styles from './Mascot.module.css';

export type MascotMood = 'idle' | 'happy';

interface MascotProps {
  mood?: MascotMood;
  className?: string;
}

/** The owl mascot. Etap 6 adds more moods (thinking, waving). */
export function Mascot({ mood = 'idle', className }: MascotProps) {
  return (
    <svg
      viewBox="0 0 240 260"
      className={[styles.mascot, className].filter(Boolean).join(' ')}
      data-mood={mood}
      data-testid="mascot"
      role="img"
      aria-label={appConfig.mascot.name}
    >
      <g className={styles.body}>
        <path d="M62 66 L44 18 L102 48 Z" fill="#7A4E2D" />
        <path d="M178 66 L196 18 L138 48 Z" fill="#7A4E2D" />
        <path className={styles.wingLeft} d="M38 126 C14 170 24 216 60 232 C54 196 52 160 38 126 Z" fill="#6E4527" />
        <path className={styles.wingRight} d="M202 126 C226 170 216 216 180 232 C186 196 188 160 202 126 Z" fill="#6E4527" />
        <ellipse cx="120" cy="140" rx="86" ry="104" fill="#8B5E3C" />
        <ellipse cx="120" cy="172" rx="58" ry="66" fill="#F3D9B1" />
        <path
          d="M96 170 q7 9 14 0 M116 170 q7 9 14 0 M106 190 q7 9 14 0 M126 190 q7 9 14 0 M86 190 q7 9 14 0"
          stroke="#D9B98C"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <g className={styles.eyesOpen}>
          <circle cx="86" cy="98" r="34" fill="#FFFFFF" />
          <circle cx="154" cy="98" r="34" fill="#FFFFFF" />
          <circle cx="90" cy="102" r="15" fill="#1B1B3A" />
          <circle cx="150" cy="102" r="15" fill="#1B1B3A" />
          <circle cx="95" cy="95" r="5" fill="#FFFFFF" />
          <circle cx="155" cy="95" r="5" fill="#FFFFFF" />
        </g>
        <g className={styles.eyesHappy}>
          <path d="M58 106 Q86 74 114 106" stroke="#1B1B3A" strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d="M126 106 Q154 74 182 106" stroke="#1B1B3A" strokeWidth="8" fill="none" strokeLinecap="round" />
          <ellipse cx="66" cy="134" rx="12" ry="7" fill="#F7A1A1" />
          <ellipse cx="174" cy="134" rx="12" ry="7" fill="#F7A1A1" />
        </g>
        <path d="M108 122 L132 122 L120 144 Z" fill="#F4A340" />
        <path
          d="M98 242 l-6 12 M106 244 l0 12 M114 242 l6 12 M126 242 l-6 12 M134 244 l0 12 M142 242 l6 12"
          stroke="#F4A340"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
```

`src/ui/Mascot.module.css`:
```css
.mascot {
  display: block;
  overflow: visible;
}

.body {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: bob 3s ease-in-out infinite;
}

.eyesHappy {
  display: none;
}

.mascot[data-mood='happy'] .eyesOpen {
  display: none;
}

.mascot[data-mood='happy'] .eyesHappy {
  display: inline;
}

.mascot[data-mood='happy'] .body {
  animation: hop 600ms ease-out 2;
}

.wingLeft,
.wingRight {
  transform-box: fill-box;
}

.wingLeft {
  transform-origin: 100% 0%;
}

.wingRight {
  transform-origin: 0% 0%;
}

.mascot[data-mood='happy'] .wingLeft {
  animation: flap-left 300ms ease-in-out 4 alternate;
}

.mascot[data-mood='happy'] .wingRight {
  animation: flap-right 300ms ease-in-out 4 alternate;
}

@keyframes bob {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-6px);
  }
}

@keyframes hop {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  40% {
    transform: translateY(-24px) scale(1.03, 0.97);
  }
}

@keyframes flap-left {
  to {
    transform: rotate(18deg);
  }
}

@keyframes flap-right {
  to {
    transform: rotate(-18deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .body,
  .mascot[data-mood='happy'] .body,
  .mascot[data-mood='happy'] .wingLeft,
  .mascot[data-mood='happy'] .wingRight {
    animation: none;
  }
}
```

- [ ] **Step 4: Failing test for the 3-second lock button**

`tests/app/ParentLockButton.test.tsx`:
```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ParentLockButton } from '../../src/app/ParentLockButton';

describe('ParentLockButton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('unlocks only after being held for the whole hold time', () => {
    const onUnlock = vi.fn();
    render(<ParentLockButton onUnlock={onUnlock} holdMs={3000} />);
    fireEvent.pointerDown(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(onUnlock).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it.each(['pointerUp', 'pointerLeave', 'pointerCancel'] as const)('cancels on %s', (eventName) => {
    const onUnlock = vi.fn();
    render(<ParentLockButton onUnlock={onUnlock} holdMs={3000} />);
    const button = screen.getByTestId('parent-lock');
    fireEvent.pointerDown(button);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent[eventName](button);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('a click alone never unlocks', () => {
    const onUnlock = vi.fn();
    render(<ParentLockButton onUnlock={onUnlock} />);
    fireEvent.click(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('marks itself while held and shows an update badge on request', () => {
    render(<ParentLockButton onUnlock={() => undefined} badge />);
    const button = screen.getByTestId('parent-lock');
    expect(screen.getByTestId('parent-lock-badge')).toBeInTheDocument();
    fireEvent.pointerDown(button);
    expect(button).toHaveAttribute('data-holding', 'true');
    fireEvent.pointerUp(button);
    expect(button).not.toHaveAttribute('data-holding');
  });
});
```
Run: `npx vitest run tests/app/ParentLockButton.test.tsx` → FAIL.

- [ ] **Step 5: Implement the lock button**

`src/app/ParentLockButton.tsx`:
```tsx
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { strings } from '../content/strings.pl';
import { LockIcon } from '../ui/icons';
import styles from './ParentLockButton.module.css';

interface ParentLockButtonProps {
  onUnlock: () => void;
  /** Show a dot, e.g. when an app update is waiting. */
  badge?: boolean;
  holdMs?: number;
}

/**
 * Small corner button that opens the parent area after a continuous hold.
 * Etap 7 adds the second step of the gate (tap the number written in words).
 */
export function ParentLockButton({ onUnlock, badge = false, holdMs = 3000 }: ParentLockButtonProps) {
  const timerRef = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  }, []);

  const start = useCallback(() => {
    cancel();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onUnlock();
    }, holdMs);
  }, [cancel, holdMs, onUnlock]);

  useEffect(() => cancel, [cancel]);

  return (
    <button
      type="button"
      className={styles.lock}
      style={{ '--hold-ms': `${holdMs}ms` } as CSSProperties}
      aria-label={strings.parentLock.label}
      data-testid="parent-lock"
      data-holding={holding ? 'true' : undefined}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) start();
      }}
      onKeyUp={cancel}
      onBlur={cancel}
    >
      <LockIcon />
      <svg className={styles.ring} viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="16" pathLength={100} />
      </svg>
      {badge && <span className={styles.badge} data-testid="parent-lock-badge" />}
    </button>
  );
}
```

`src/app/ParentLockButton.module.css`:
```css
.lock {
  position: absolute;
  /* Top-RIGHT on purpose: iPadOS 26 window controls sit top-left. The max() guards against the
     WebKit bug where env(safe-area-inset-top) is 0 under a translucent status bar. */
  top: calc(max(env(safe-area-inset-top), 24px) + 12px);
  right: calc(12px + env(safe-area-inset-right));
  z-index: 10;
  width: 56px;
  height: 56px;
  padding: 14px;
  border: none;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.55);
  color: rgb(27 27 58 / 0.55);
  /* The browser must never claim this touch for panning, or it fires pointercancel mid-hold. */
  touch-action: none;
}

.lock > svg:first-child {
  width: 100%;
  height: 100%;
  fill: currentColor;
}

.ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
  pointer-events: none;
}

.ring circle {
  fill: none;
  stroke: var(--color-focus);
  stroke-width: 3;
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
}

.lock[data-holding='true'] .ring circle {
  animation: fill-ring var(--hold-ms, 3000ms) linear forwards;
}

.badge {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #e5484d;
  border: 2px solid #fff;
}

@keyframes fill-ring {
  to {
    stroke-dashoffset: 0;
  }
}
```
(The hold ring is functional feedback, so it deliberately ignores `prefers-reduced-motion`.)

Run: `npx vitest run tests/app/ParentLockButton.test.tsx` → PASS.

- [ ] **Step 6: Rotate overlay**

`src/app/RotateOverlay.tsx`:
```tsx
import { strings } from '../content/strings.pl';
import { TabletIcon } from '../ui/icons';
import styles from './RotateOverlay.module.css';

/**
 * Shown by a pure CSS media query whenever the viewport is portrait (iPad cannot lock
 * orientation). The child cannot read, so the animated tablet carries the message; the small
 * line is for the parent (rotation lock on).
 */
export function RotateOverlay() {
  return (
    <div className={styles.overlay} data-testid="rotate-overlay" role="status">
      <div className={styles.device}>
        <TabletIcon />
      </div>
      <p className={styles.text}>{strings.rotate.message}</p>
      <p className={styles.hint}>{strings.rotate.parentHint}</p>
    </div>
  );
}
```

`src/app/RotateOverlay.module.css`:
```css
.overlay {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 1000;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 32px;
  background: var(--color-sky-top);
  color: var(--color-ink);
}

.device {
  width: 160px;
  height: 160px;
  animation: rotate-hint 2.4s ease-in-out infinite;
}

.device svg {
  width: 100%;
  height: 100%;
}

.text {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
}

.hint {
  max-width: 32em;
  margin: 0;
  padding: 0 24px;
  font-family: system-ui, sans-serif;
  font-size: 16px;
  text-align: center;
  opacity: 0.8;
}

@keyframes rotate-hint {
  0%,
  20% {
    transform: rotate(0deg);
  }
  60%,
  100% {
    transform: rotate(-90deg);
  }
}

@media (orientation: portrait) {
  .overlay {
    display: flex;
  }
}

@media (prefers-reduced-motion: reduce) {
  .device {
    animation: none;
    transform: rotate(-90deg);
  }
}
```

- [ ] **Step 7: Failing StartScreen test**

`tests/screens/StartScreen.test.tsx`:
```tsx
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../src/audio/audioContext', () => ({
  unlockAudio: vi.fn(() => Promise.resolve('running')),
  useAudioState: vi.fn(() => 'suspended'),
}));
vi.mock('../../src/audio/chime', () => ({ playChime: vi.fn(() => true) }));
vi.mock('../../src/platform/display', () => ({ enterFullscreen: vi.fn(() => Promise.resolve(true)) }));
vi.mock('../../src/platform/orientation', () => ({ tryLockLandscape: vi.fn(() => Promise.resolve(true)) }));
vi.mock('../../src/platform/storage', () => ({ requestPersistentStorage: vi.fn(() => Promise.resolve('granted')) }));

import { StartScreen } from '../../src/screens/StartScreen';
import { unlockAudio } from '../../src/audio/audioContext';
import { playChime } from '../../src/audio/chime';
import { enterFullscreen } from '../../src/platform/display';
import { tryLockLandscape } from '../../src/platform/orientation';
import { requestPersistentStorage } from '../../src/platform/storage';

describe('StartScreen', () => {
  it('shows the mascot and one big play button', () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    expect(screen.getByTestId('mascot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zaczynamy!' })).toBeInTheDocument();
    expect(screen.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'suspended');
  });

  it('starts everything that needs a user gesture synchronously on tap, fullscreen last', () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(screen.getByTestId('play-button'));
    expect(unlockAudio).toHaveBeenCalledTimes(1);
    expect(requestPersistentStorage).toHaveBeenCalledTimes(1);
    expect(enterFullscreen).toHaveBeenCalledTimes(1);
    // requestFullscreen may consume the user activation, so it must come after the audio unlock.
    const firstCall = (fn: { mock: { invocationCallOrder: number[] } }) =>
      fn.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY;
    expect(firstCall(vi.mocked(unlockAudio))).toBeLessThan(firstCall(vi.mocked(enterFullscreen)));
    expect(firstCall(vi.mocked(requestPersistentStorage))).toBeLessThan(
      firstCall(vi.mocked(enterFullscreen)),
    );
  });

  it('then locks landscape, plays the chime and makes the mascot happy', async () => {
    render(<StartScreen onOpenParent={() => undefined} />);
    fireEvent.click(screen.getByTestId('play-button'));
    // RTL's waitFor wraps polling in act(), so the async setMood() render is flushed.
    await waitFor(() => expect(screen.getByTestId('mascot')).toHaveAttribute('data-mood', 'happy'));
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(tryLockLandscape).toHaveBeenCalledTimes(1);
  });
});
```
Run: `npx vitest run tests/screens/StartScreen.test.tsx` → FAIL.

- [ ] **Step 8: Implement StartScreen**

`src/screens/StartScreen.tsx`:
```tsx
import { useEffect, useState } from 'react';
import { unlockAudio, useAudioState } from '../audio/audioContext';
import { playChime } from '../audio/chime';
import { ParentLockButton } from '../app/ParentLockButton';
import { strings } from '../content/strings.pl';
import { enterFullscreen } from '../platform/display';
import { tryLockLandscape } from '../platform/orientation';
import { requestPersistentStorage } from '../platform/storage';
import { usePwaStatus } from '../pwa/pwaStatus';
import { PlayIcon } from '../ui/icons';
import { Mascot, type MascotMood } from '../ui/Mascot';
import styles from './StartScreen.module.css';

const HAPPY_MS = 1500;

interface StartScreenProps {
  onOpenParent: () => void;
}

export function StartScreen({ onOpenParent }: StartScreenProps) {
  const audioState = useAudioState();
  const { needRefresh } = usePwaStatus();
  const [mood, setMood] = useState<MascotMood>('idle');

  useEffect(() => {
    if (mood !== 'happy') return;
    const timer = window.setTimeout(() => setMood('idle'), HAPPY_MS);
    return () => window.clearTimeout(timer);
  }, [mood]);

  const handlePlay = () => {
    // Everything that needs user activation starts here, synchronously, before any await.
    // Order matters: audio first, fullscreen last (requesting it may consume the activation).
    const audio = unlockAudio();
    void requestPersistentStorage();
    const fullscreen = enterFullscreen();
    // Android allows lock() only when fullscreen or installed; elsewhere it is a no-op.
    void fullscreen.then((ok) => (ok ? tryLockLandscape() : false));
    void audio.then((state) => {
      if (state === 'running') playChime();
      setMood('happy');
    });
  };

  return (
    <main className={styles.screen} data-testid="start-screen" data-audio-state={audioState}>
      <ParentLockButton onUnlock={onOpenParent} badge={needRefresh} />
      <div className={styles.stage}>
        <Mascot mood={mood} className={styles.mascot} />
        <button
          type="button"
          className={styles.play}
          onClick={handlePlay}
          aria-label={strings.start.play}
          data-testid="play-button"
        >
          <PlayIcon />
        </button>
      </div>
    </main>
  );
}
```

`src/screens/StartScreen.module.css`:
```css
.screen {
  position: relative;
  width: 100%;
  height: 100%;
  padding: calc(var(--gap) + env(safe-area-inset-top)) calc(var(--gap) + env(safe-area-inset-right))
    calc(var(--gap) + env(safe-area-inset-bottom)) calc(var(--gap) + env(safe-area-inset-left));
  background: linear-gradient(
    to bottom,
    var(--color-sky-top) 0%,
    var(--color-sky-bottom) 72%,
    var(--color-grass) 72%,
    var(--color-grass-dark) 100%
  );
}

.stage {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(32px, 7vw, 120px);
  height: 100%;
}

.mascot {
  height: min(62vh, 440px);
  width: auto;
}

.play {
  display: grid;
  place-items: center;
  width: clamp(150px, 18vw, 210px);
  aspect-ratio: 1;
  border: none;
  border-radius: 50%;
  background: var(--color-primary);
  box-shadow:
    0 10px 0 var(--color-primary-dark),
    0 18px 32px rgb(0 0 0 / 0.2);
  transition:
    transform 120ms ease,
    box-shadow 120ms ease;
}

.play:active {
  transform: translateY(6px);
  box-shadow:
    0 4px 0 var(--color-primary-dark),
    0 8px 16px rgb(0 0 0 / 0.2);
}

.play svg {
  width: 46%;
  height: 46%;
  margin-left: 8%;
  fill: #ffffff;
}
```

Run: `npx vitest run tests/screens/StartScreen.test.tsx` → PASS.

- [ ] **Step 9: Failing ParentScreen test**

`tests/screens/ParentScreen.test.tsx`:
```tsx
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ParentScreen } from '../../src/screens/parent/ParentScreen';
import { PwaStatusContext, type PwaStatus } from '../../src/pwa/pwaStatus';

function renderWith(status: Partial<PwaStatus>, onClose = vi.fn()) {
  const value: PwaStatus = {
    offlineReady: false,
    needRefresh: false,
    applyUpdate: vi.fn(() => Promise.resolve()),
    checkForUpdate: vi.fn(() => Promise.resolve()),
    ...status,
  };
  render(
    <PwaStatusContext.Provider value={value}>
      <ParentScreen onClose={onClose} />
    </PwaStatusContext.Provider>,
  );
  return { value, onClose };
}

describe('ParentScreen', () => {
  it('shows the build version and closes with "Wróć"', () => {
    const { onClose } = renderWith({});
    expect(screen.getByText(/0\.0\.0-test/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers to install a waiting update only when there is one', () => {
    renderWith({});
    expect(screen.queryByRole('button', { name: 'Zainstaluj aktualizację' })).toBeNull();
  });

  it('installs the waiting update on request', () => {
    const { value } = renderWith({ needRefresh: true });
    fireEvent.click(screen.getByRole('button', { name: 'Zainstaluj aktualizację' }));
    expect(value.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('checks for an update as soon as it opens (iOS resumes apps without navigating)', () => {
    const { value } = renderWith({});
    expect(value.checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('shows how the app is running (jsdom = plain browser tab on an unknown device)', () => {
    renderWith({});
    expect(screen.getByText('karta przeglądarki')).toBeInTheDocument();
    expect(screen.getByText('inne')).toBeInTheDocument();
  });
});
```
Run: `npx vitest run tests/screens/ParentScreen.test.tsx` → FAIL.

- [ ] **Step 10: Implement ParentScreen**

`src/screens/parent/ParentScreen.tsx`:
```tsx
import { useEffect, useState } from 'react';
import { unlockAudio, useAudioState } from '../../audio/audioContext';
import { playChime } from '../../audio/chime';
import { strings } from '../../content/strings.pl';
import { getDisplayMode } from '../../platform/display';
import { detectPlatform } from '../../platform/platform';
import { getStorageInfo, type StorageInfo } from '../../platform/storage';
import { usePwaStatus } from '../../pwa/pwaStatus';
import styles from './ParentScreen.module.css';

const s = strings.parent;

function formatMegabytes(bytes: number | null): string {
  return bytes === null ? s.unknown : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function yesNoUnknown(value: boolean | null): string {
  if (value === null) return s.unknown;
  return value ? s.yes : s.no;
}

interface ParentScreenProps {
  onClose: () => void;
}

/** Etap 1 placeholder of the parent panel: device diagnostics + install help + app update. */
export function ParentScreen({ onClose }: ParentScreenProps) {
  const pwa = usePwaStatus();
  const { checkForUpdate } = pwa;
  const audioState = useAudioState();
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const controlled = typeof navigator !== 'undefined' && navigator.serviceWorker?.controller != null;
  const platform = detectPlatform();
  const displayMode = getDisplayMode();

  useEffect(() => {
    let alive = true;
    void getStorageInfo().then((info) => {
      if (alive) setStorage(info);
    });
    return () => {
      alive = false;
    };
  }, []);

  // An installed iOS app resumes from the background without a navigation, so the browser
  // never checks for a new service worker on its own: do it whenever the parent opens this panel.
  useEffect(() => {
    void checkForUpdate();
  }, [checkForUpdate]);

  const rows: Array<[string, string]> = [
    [s.version, `${__APP_VERSION__} (${__BUILD_SHA__}, ${__BUILD_DATE__.slice(0, 10)})`],
    [s.platform, s.platformNames[platform]],
    [s.displayMode, s.displayModes[displayMode]],
    [s.offline, controlled || pwa.offlineReady ? s.offlineOn : s.offlineOff],
    [s.update, pwa.needRefresh ? s.updateAvailable : s.upToDate],
    [s.storage, yesNoUnknown(storage?.persisted ?? null)],
    [s.storageUsage, `${formatMegabytes(storage?.usageBytes ?? null)} / ${formatMegabytes(storage?.quotaBytes ?? null)}`],
    [s.audio, s.audioStates[audioState]],
    [s.wakeLock, 'wakeLock' in navigator ? s.supported : s.notSupported],
    [s.screen, `${window.innerWidth} × ${window.innerHeight}`],
  ];

  return (
    <main className={styles.screen} data-testid="parent-screen">
      <header className={styles.header}>
        <h1>{s.title}</h1>
        <button type="button" className={styles.button} onClick={onClose}>
          {s.back}
        </button>
      </header>
      <div className={styles.columns}>
        <section>
          <h2>{s.diagnosticsTitle}</h2>
          <dl className={styles.list}>
            {rows.map(([label, value]) => (
              <div key={label} className={styles.row}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {platform === 'ios' && displayMode === 'browser' && (
            <p className={styles.warning} role="note" data-testid="ios-browser-warning">
              {s.iosBrowserWarning}
            </p>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                void unlockAudio().then(() => playChime());
              }}
            >
              {s.testSound}
            </button>
            {pwa.needRefresh ? (
              <button type="button" className={styles.primary} onClick={() => void pwa.applyUpdate()}>
                {s.installUpdate}
              </button>
            ) : (
              <button type="button" className={styles.button} onClick={() => void pwa.checkForUpdate()}>
                {s.checkUpdate}
              </button>
            )}
          </div>
        </section>
        <section>
          <h2>{s.installTitle}</h2>
          <ul className={styles.steps}>
            {s.installSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
```

`src/screens/parent/ParentScreen.module.css`:
```css
.screen {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: calc(24px + env(safe-area-inset-top)) calc(32px + env(safe-area-inset-right))
    calc(24px + env(safe-area-inset-bottom)) calc(32px + env(safe-area-inset-left));
  background: var(--color-surface);
  font-family: system-ui, sans-serif;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.header h1 {
  margin: 0;
  font-size: 28px;
}

.columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 32px;
}

.columns h2 {
  font-size: 20px;
}

.list {
  margin: 0;
}

.row {
  display: grid;
  grid-template-columns: 11em 1fr;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #e6e6ef;
}

.row dt {
  font-weight: 600;
}

.row dd {
  margin: 0;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
}

.warning {
  margin: 16px 0 0;
  padding: 12px 16px;
  border-radius: 12px;
  background: #fff4d6;
  border: 2px solid #e0a100;
  line-height: 1.4;
}

.button,
.primary {
  min-height: 48px;
  padding: 0 20px;
  border-radius: 12px;
  border: 2px solid var(--color-focus);
  background: #fff;
  font-size: 16px;
  font-weight: 600;
}

.primary {
  background: var(--color-focus);
  color: #fff;
}

.steps {
  padding-left: 1.2em;
  line-height: 1.5;
}

.steps li + li {
  margin-top: 8px;
}
```

Run: `npx vitest run tests/screens` → PASS.

- [ ] **Step 11: App + bootstrap**

`tests/app/App.test.tsx`:
```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/app/App';

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts on the Start screen and opens the parent screen after a 3 s hold', () => {
    render(<App />);
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByTestId('parent-lock'));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('parent-screen')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wróć' }));
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
  });

  it('always renders the portrait overlay (CSS decides visibility)', () => {
    render(<App />);
    expect(screen.getByTestId('rotate-overlay')).toBeInTheDocument();
  });
});
```

`src/app/App.tsx`:
```tsx
import { useState } from 'react';
import { ParentScreen } from '../screens/parent/ParentScreen';
import { StartScreen } from '../screens/StartScreen';
import styles from './App.module.css';
import { RotateOverlay } from './RotateOverlay';

type Screen = 'start' | 'parent';

/** Screens are plain state: no router and no URL paths (works on GitHub Pages without rewrites). */
export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  return (
    <div className={styles.app}>
      {screen === 'start' && <StartScreen onOpenParent={() => setScreen('parent')} />}
      {screen === 'parent' && <ParentScreen onClose={() => setScreen('start')} />}
      <RotateOverlay />
    </div>
  );
}
```

`src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';

installGestureGuards(document);
installAudioAutoResume(document);

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <PwaProvider>
      <App />
    </PwaProvider>
  </StrictMode>,
);
```
(Check that the four `files/andika-{latin,latin-ext}-{400,700}-normal.woff2` files exist in `node_modules/@fontsource/andika/`. After `npm run build`, `ls dist/assets/*.woff2` must list exactly those four fonts: no cyrillic, vietnamese or `.woff` files.)

- [ ] **Step 12: Run everything**

Run: `npm run format && npm run lint && npm run typecheck && npm test && npm run build`
Expected: all pass.

- [ ] **Step 13: Commit**

```bash
git add src/content/strings.pl.ts src/app/fonts.css src/app/global.css src/app/App.module.css src/app/App.tsx src/app/ParentLockButton.tsx src/app/ParentLockButton.module.css src/app/RotateOverlay.tsx src/app/RotateOverlay.module.css src/ui/Mascot.tsx src/ui/Mascot.module.css src/ui/icons.tsx src/screens/StartScreen.tsx src/screens/StartScreen.module.css src/screens/parent/ParentScreen.tsx src/screens/parent/ParentScreen.module.css src/main.tsx tests/app/ParentLockButton.test.tsx tests/app/App.test.tsx tests/screens/StartScreen.test.tsx tests/screens/ParentScreen.test.tsx
git commit -m "feat: add Start screen with owl mascot, portrait overlay and parent diagnostics"
```

---

### Task 7: End-to-end tests on the production build (Chromium tablet + WebKit iPad)

**Files:**
- Create: `playwright.config.ts`, `e2e/helpers.ts`, `e2e/start.spec.ts`, `e2e/pwa.spec.ts`, `e2e/offline.spec.ts`, `e2e/network.spec.ts`

- [ ] **Step 1: Install browsers and pick device descriptors**

```bash
npx playwright install chromium webkit
node -e "const {devices}=require('@playwright/test');console.log(Object.keys(devices).filter(d=>/iPad|Tab/.test(d)).join('\n'))"
```
Use a landscape Android tablet descriptor (e.g. `Galaxy Tab S4 landscape` or the newest "Galaxy Tab" one listed) for Chromium and a landscape iPad descriptor (e.g. `iPad Pro 11 landscape`) for WebKit.

- [ ] **Step 2: `playwright.config.ts`**

```ts
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_PATH = '/czytanie/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    trace: 'retain-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [
    { name: 'android-tablet', use: { ...devices['Galaxy Tab S4 landscape'] } },
    { name: 'ipad', use: { ...devices['iPad Pro 11 landscape'] } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    env: { BASE_PATH },
    url: `http://localhost:${PORT}${BASE_PATH}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
```
IMPORTANT: navigate with `page.goto('./')` (relative to `baseURL`), never `page.goto('/')`, which would leave the `/czytanie/` base path.

- [ ] **Step 3: Specs**

`e2e/helpers.ts`:
```ts
import type { Page } from '@playwright/test';

/** Press and hold the parent lock with a mouse pointer for `ms` milliseconds. */
export async function holdParentLock(page: Page, ms = 3300): Promise<void> {
  const box = await page.getByTestId('parent-lock').boundingBox();
  if (!box) throw new Error('parent lock not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
```

`e2e/start.spec.ts`:
```ts
import { expect, test } from '@playwright/test';
import { holdParentLock } from './helpers';

test('Start screen: mascot and a big play button, nothing scrolls', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByTestId('mascot')).toBeVisible();
  const play = page.getByTestId('play-button');
  await expect(play).toBeVisible();
  const box = await play.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(96);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(96);
  await expect(page.getByTestId('rotate-overlay')).toBeHidden();
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    y: document.documentElement.scrollHeight - window.innerHeight,
  }));
  expect(overflow.x).toBeLessThanOrEqual(0);
  expect(overflow.y).toBeLessThanOrEqual(0);
});

test('child-proof CSS is active', async ({ page }) => {
  await page.goto('./');
  const style = await page.evaluate(() => {
    const css = getComputedStyle(document.body);
    return { touchAction: css.touchAction, userSelect: css.userSelect || css.webkitUserSelect };
  });
  expect(style.touchAction).toBe('manipulation');
  expect(style.userSelect).toBe('none');
});

test('tapping play unlocks audio', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('play-button').tap();
  await expect(page.getByTestId('start-screen')).toHaveAttribute('data-audio-state', 'running');
});

test('portrait shows the rotate overlay', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('./');
  await expect(page.getByTestId('rotate-overlay')).toBeVisible();
});

test('parent screen needs a 3 s hold, and "Wróć" returns to Start', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('parent-lock').tap();
  await expect(page.getByTestId('parent-screen')).toBeHidden();
  await holdParentLock(page);
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  await page.getByRole('button', { name: 'Wróć' }).click();
  await expect(page.getByTestId('start-screen')).toBeVisible();
});
```

`e2e/pwa.spec.ts`:
```ts
import { expect, test } from '@playwright/test';

test('manifest and icons are valid for installation under the base path', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifestUrl = new URL(href ?? '', page.url()).toString();
  const response = await request.get(manifestUrl);
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as {
    lang: string;
    display: string;
    orientation: string;
    start_url: string;
    scope: string;
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };
  expect(manifest).toMatchObject({
    lang: 'pl',
    display: 'fullscreen',
    orientation: 'landscape',
    start_url: '/czytanie/',
    scope: '/czytanie/',
  });
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, manifestUrl).toString())).ok()).toBe(true);
  }
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(appleIcon?.startsWith('/czytanie/')).toBe(true);
  expect((await request.get(new URL(appleIcon ?? '', page.url()).toString())).ok()).toBe(true);
});

test('Content-Security-Policy meta is present and placeholders are filled', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('Czytam z Sówką');
  expect(await page.content()).not.toMatch(/%(APP_[A-Z_]+|THEME_COLOR)%/);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'self'");
});

test('the service worker precaches the app shell and only the Polish font subsets', async ({
  request,
  baseURL,
}) => {
  const response = await request.get(new URL('sw.js', baseURL).toString());
  expect(response.ok()).toBe(true);
  const sw = await response.text();
  // Workbox inlines the precache manifest as [{url:"…",revision:…}, …].
  const urls = [...sw.matchAll(/url:\s*"([^"]+)"/g)].map((match) => match[1] ?? '');
  expect(urls).toContain('index.html');
  expect(urls).toContain('manifest.webmanifest');
  expect(new Set(urls).size).toBe(urls.length);
  for (const font of ['andika-latin-400', 'andika-latin-700', 'andika-latin-ext-400', 'andika-latin-ext-700']) {
    expect(urls.some((url) => url.includes(font))).toBe(true);
  }
  expect(urls.filter((url) => /\.woff2?$/.test(url))).toHaveLength(4);
  expect(sw).not.toMatch(/cyrillic|vietnamese/);
});
```
(If the generated `sw.js` uses a different manifest syntax, adapt the regex, not the assertions.)

`e2e/offline.spec.ts`:
```ts
import { expect, test } from '@playwright/test';

test('the app opens offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Offline service-worker emulation is verified in Chromium');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // First install does not claim the open page (prompt mode); a reload puts it under the SW.
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByTestId('play-button')).toBeVisible();
  // document.fonts.check() returns true when no @font-face matches at all, so load explicitly:
  // load() rejects if the font file cannot be fetched (i.e. it was not precached).
  const fontLoaded = await page.evaluate(async () => {
    const faces = await document.fonts.load('700 64px Andika', 'ŻÓŁW ąęś');
    return faces.length > 0 && faces.every((face) => face.status === 'loaded');
  });
  expect(fontLoaded).toBe(true);
  await context.setOffline(false);
});
```

`e2e/network.spec.ts`:
```ts
import { expect, test } from '@playwright/test';
import { holdParentLock } from './helpers';

test('no request leaves the app origin and no CSP violations occur', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? '').origin;
  const foreign: string[] = [];
  const cspErrors: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith('data:') && !url.startsWith('blob:')) foreign.push(url);
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content[- ]Security[- ]Policy/i.test(message.text())) {
      cspErrors.push(message.text());
    }
  });

  await page.goto('./');
  await page.getByTestId('play-button').tap();
  await holdParentLock(page);
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  await page.waitForLoadState('networkidle');

  expect(foreign).toEqual([]);
  expect(cspErrors).toEqual([]);
});
```

- [ ] **Step 4: Run**

Run: `npm run test:e2e`
Expected: all tests pass in both projects (the offline test is skipped in WebKit). If a WebKit-only failure is caused by the headless WebKit build rather than the app (e.g. AudioContext never reaches `running` without a real audio device), skip that one assertion for WebKit with `test.skip(browserName === 'webkit', '<reason>')` and record the reason in the report. Never weaken a Chromium assertion.

- [ ] **Step 5: Commit**

```bash
git add playwright.config.ts e2e/helpers.ts e2e/start.spec.ts e2e/pwa.spec.ts e2e/offline.spec.ts e2e/network.spec.ts
git commit -m "test: add Playwright e2e for start screen, PWA install, offline and network isolation"
```

---

### Task 8: Bundle-size budget

**Files:**
- Create: `scripts/check-bundle-size.mjs`

- [ ] **Step 1: Script**

```js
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
console.log(`${(total / 1024).toFixed(1).padStart(8)} KB  total gzip (limit ${LIMIT_BYTES / 1024} KB)`);

if (total > LIMIT_BYTES) {
  console.error('Bundle size budget exceeded.');
  process.exit(1);
}
```

- [ ] **Step 2: Run**

Run: `npm run build && npm run check:size`
Expected: a list of assets and a total well below 500 KB, exit code 0.

- [ ] **Step 3: Commit**

```bash
git add scripts/check-bundle-size.mjs
git commit -m "build: enforce the 500 KB gzip bundle budget"
```

---

### Task 9: CI and GitHub Pages deployment

**Files:**
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1: Workflow**

```yaml
name: CI & GitHub Pages

on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm test
      - run: npx playwright install --with-deps chromium webkit
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v7
        if: failure()
        with:
          name: playwright-report
          path: playwright-report
          retention-days: 7

  deploy:
    if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'
    needs: test
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    concurrency:
      group: pages
      cancel-in-progress: false
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - id: pages
        uses: actions/configure-pages@v6
      - run: npm run build
        env:
          # "/<repo>" for a project site, "" for a custom domain or <user>.github.io
          BASE_PATH: ${{ steps.pages.outputs.base_path }}
      - run: npm run check:size
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v5
```
(These majors were verified on 2026-12-09: checkout v7.0.1, setup-node v7.2.0, configure-pages v6.0.0, upload-pages-artifact v5.0.0, deploy-pages v5.0.1, upload-artifact v7.0.2 — all Node 24 actions; GitHub removed Node 20 from runners. GitHub's own docs page still shows older majors.)

- [ ] **Step 2: Validate**

Run: `npx --yes @action-validator/cli .github/workflows/deploy.yml || npx --yes yaml-lint .github/workflows/deploy.yml`
Expected: no errors (if neither validator can be installed, at least parse the file: `node -e "require('node:fs');" ` is not enough; use `python3 -c "import yaml,sys;yaml.safe_load(open('.github/workflows/deploy.yml'))"` if PyYAML is available, otherwise report that it was not validated).

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/deploy.yml
git commit -m "ci: run checks and deploy to GitHub Pages"
```

---

### Task 10: Project docs

**Files:**
- Create: `CLAUDE.md`, `README.md`

- [ ] **Step 1: `CLAUDE.md`**

```md
# Czytam z Sówką
PWA do nauki czytania po polsku dla 5-latka. Specyfikacja: SPEC.md, uzasadnienie: ANALIZA.md, uwagi i decyzje do specyfikacji: docs/UWAGI-DO-SPECYFIKACJI.md, hosting: docs/HOSTING.md.

Zasady:
- Dziecko nie czyta poleceń: każda instrukcja dla dziecka jest audio.
- Uczymy głosek, nie nazw liter. Nigdy nie używaj TTS do pojedynczych głosek.
- Słowa w ćwiczeniach tylko z liter już poznanych (test walidacji curriculum musi przechodzić).
- Brak kar, presji czasu, reklam, linków zewnętrznych, żądań sieciowych w runtime (CSP w buildzie to wymusza).
- Logika w src/engine to czyste funkcje z testami; RNG i data wstrzykiwane.
- Teksty UI tylko w src/content/strings.pl.ts; nazwa aplikacji, maskotki i kolory tylko w src/config/app.config.ts.
- Przed commitem: npm run lint && npm run typecheck && npm test.

Technicznie:
- Ekrany to stan Reacta (bez routera, ścieżek URL i `history.pushState`), więc GitHub Pages nie potrzebuje przekierowań, a gest „wstecz” na iPadzie nie ma dokąd wrócić.
- `BASE_PATH` ustawia ścieżkę bazową buildu (np. `/czytanie/`); e2e testują build z `/czytanie/` – w testach używaj `page.goto('./')`.
- Odblokowanie audio, pełny ekran i blokadę orientacji wywołuj synchronicznie w handlerze `click`, przed pierwszym `await`; `requestFullscreen` jako ostatnie (może zużyć aktywację).
- Pełny ekran (Fullscreen API) tylko na Androidzie; na iPadzie nigdy. Wykrywanie instalacji: `getDisplayMode()` (uwzględnia `display-mode: fullscreen`).
- Na iPadzie nie da się zablokować orientacji: nakładka „obróć tablet” zostaje zawsze.
- Żadnych przycisków w lewym górnym rogu (kontrolki okna iPadOS 26) i min. `max(env(safe-area-inset-top), 24px)` od górnej krawędzi.
- Service worker w trybie `prompt`: aktualizację instaluje tylko rodzic z panelu, nigdy w trakcie sesji dziecka. Nigdy nie zmieniaj nazwy `sw.js`.
- Prekeszowanie: lista w `workbox.globPatterns` (jedyne źródło). Nowe typy plików (np. mp3 w Etapie 3) dopisz tam; pliki > 2 MiB wymagają `maximumFileSizeToCacheInBytes`.
- Czcionka: tylko podzbiory latin + latin-ext Andiki (`src/app/fonts.css`); teksty w treściach w NFC.
- TypeScript zostaje na 6.0.x (TS 7 nie ma API dla typescript-eslint). Wersje zależności przypięte dokładnie.
- Komendy: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run check` (lint + typy + testy + build + budżet rozmiaru).
```

- [ ] **Step 2: `README.md`** (Polish; cover: what it is; requirements Node 24; `npm ci`, `npm run dev` (the dev server listens on the LAN, but `http://192.168…` is not a secure context: no service worker, no microphone, no persistent storage, so PWA behaviour can only be judged over HTTPS); tests (`npm test`, `npx playwright install chromium webkit`, `npm run test:e2e`); `npm run check`; deployment to GitHub Pages (create the repo — public on GitHub Free, so never commit personal data — push `main`, Settings → Pages → Source: **GitHub Actions**; the address is `https://<user>.github.io/<repo>/`; a custom domain works without code changes because the workflow takes the base path from `actions/configure-pages`; choose the final address BEFORE the parent records anything, because data belongs to the address — see docs/HOSTING.md); installing on iPad and Android (same steps as `strings.parent.installSteps`); how to verify Etap 1 on the tablet (checklist: icon on the home screen; opens without browser bars (Android: full screen; iPad: standalone with the status bar visible — expected); ▶ plays the chime and the owl hops, also with the iPad in silent mode; portrait shows the rotate overlay; pinch-zoom, long-press menu, text selection and double-tap zoom do nothing; parent screen via a 3 s hold on the padlock shows "Tryb uruchomienia: aplikacja z ekranu głównego", "Działanie offline: gotowe" and "Trwała pamięć: tak"; then close the app, airplane mode, reopen from the icon → works); testing on a real tablet before deploying: Android — Chrome DevTools USB port forwarding to `http://localhost:4173` (localhost is a secure context); iPad — `npm run build && npm run preview`, then `npx cloudflared tunnel --url http://localhost:4173` gives a temporary `https://….trycloudflare.com` URL (allowed in `vite.config.ts`; public to anyone with the link; each run is a new origin, so its data is separate from the child's installed app); link to docs/HOSTING.md and docs/UWAGI-DO-SPECYFIKACJI.md.)

- [ ] **Step 3: Commit**

```bash
git add CLAUDE.md README.md
git commit -m "docs: add project rules and README with deploy and tablet instructions"
```

---

### Task 11: Final verification

- [ ] **Step 1:** `npm run check && npm run test:e2e`. Expected: everything green; quote the summary lines in the report.
- [ ] **Step 2:** Screenshots of the production build for review (save OUTSIDE the repo, in `/private/tmp/claude-501/s/723467758700/scratchpad/etap1/`): Start screen in landscape (Chromium tablet + WebKit iPad), Start screen right after tapping ▶ (happy mascot), portrait overlay, parent screen. Use a short Playwright script or `npx playwright screenshot`.
- [ ] **Step 3:** `git status` must be clean; `git log --oneline main..HEAD` lists the task commits.
