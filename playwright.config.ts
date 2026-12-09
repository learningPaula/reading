import { defineConfig, devices } from '@playwright/test';

// Not a default port of `vite` (5173+) or `vite preview` (4173+): locally an already running
// server is reused, and a plain `npm run preview` (base "/") must never be mistaken for the e2e
// build. Not 4317 either: that is the OpenTelemetry collector's default (OTLP/gRPC) port.
const PORT = 4373;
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
    // --bypass-lock: Vite 8.4 refuses a second `vite preview` of the same project, and this one
    // must run on its own port even while a manual `npm run preview` is open.
    command: `npm run build && npx vite preview --port ${PORT} --strictPort --bypass-lock`,
    env: { BASE_PATH },
    url: `http://localhost:${PORT}${BASE_PATH}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
