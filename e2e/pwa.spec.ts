import { expect, test } from '@playwright/test';
import bundled from '../src/audio/bundled-audio.json' with { type: 'json' };
import { appConfig } from '../src/config/app.config';

test('manifest and icons are valid for installation under the base path', async ({
  page,
  request,
  baseURL,
}) => {
  const base = new URL(baseURL ?? '').pathname;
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
    start_url: base,
    scope: base,
  });
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  );
  expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, manifestUrl).toString())).ok()).toBe(true);
  }
  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(appleIcon?.startsWith(base)).toBe(true);
  expect((await request.get(new URL(appleIcon ?? '', page.url()).toString())).ok()).toBe(true);
});

test('Content-Security-Policy meta is present and placeholders are filled', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle(appConfig.name);
  expect(await page.content()).not.toMatch(/%(APP_[A-Z_]+|THEME_COLOR)%/);
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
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
  for (const font of [
    'andika-latin-400',
    'andika-latin-700',
    'andika-latin-ext-400',
    'andika-latin-ext-700',
  ]) {
    expect(urls.some((url) => url.includes(font))).toBe(true);
  }
  expect(urls.filter((url) => /\.woff2?$/.test(url))).toHaveLength(4);
  expect(sw).not.toMatch(/cyrillic|vietnamese/);
  // Every generated phrase, syllable and word (G21).
  expect(
    urls.filter((url) => /^audio\/(phrases|syllables|words)\/[a-z0-9_]+\.mp3$/.test(url)),
  ).toHaveLength(Object.keys(bundled.files).length);
});

test('the licences of everything shipped are next to the app, and stored with it', async ({
  request,
  baseURL,
}) => {
  const get = async (path: string) => (await request.get(new URL(path, baseURL).toString())).text();
  const licences = await get('licencje.txt');
  expect(licences).toContain('SIL OPEN FONT LICENSE');
  const sw = await get('sw.js');
  expect(sw).toContain('url:"licencje.txt"');
  const workbox = /"\.\/(workbox-[0-9a-f]+)"/.exec(sw)?.[1];
  const modules = new Set(
    [...(await get(`${String(workbox)}.js`)).matchAll(/workbox:([a-z-]+):/g)].map((m) => m[1]),
  );
  expect(modules.size).toBeGreaterThan(2);
  for (const module of modules) expect(licences).toContain(`workbox-${String(module)} `);
  // what the build itself adds: the loader of sw.js and the start of the main script
  if (sw.includes('self.define')) expect(licences).toContain('rollup-plugin-off-main-thread ');
  const script = /src="[^"]*(assets\/[^"]+\.js)"/.exec(await get('index.html'))?.[1];
  if ((await get(String(script))).includes('modulepreload')) {
    expect(licences).toContain('VoidZero Inc. and Vite contributors');
  }
});
