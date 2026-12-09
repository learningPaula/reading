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
