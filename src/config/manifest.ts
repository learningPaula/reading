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
      {
        src: 'maskable-icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
