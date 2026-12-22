/** Its text is the name of the bundle, so it is another one in every version (vite.config.ts). */
export const VERSION_FILE = 'version.txt';

/**
 * Workbox stores the files of a version one after another, in the order of this list, and that can
 * break off anywhere. The bundle comes first and the file that names it last: with both of them a
 * version is complete, and nothing of it was lost meanwhile (src/pwa/stored.ts).
 *
 * The page names the bundle too, and it comes right behind it. Half of a version can be in use
 * (src/pwa/updates.ts), and there a page without its bundle would be blank. And when a new version
 * is released during the download, what comes later is already from that one.
 *
 * (The plugin adds manifest.webmanifest at the very end.)
 */
export function inStoringOrder<File extends { url: string }>(files: readonly File[]): File[] {
  const rank = ({ url }: File) =>
    url.endsWith('.js') ? 0 : url === 'index.html' ? 1 : url === VERSION_FILE ? 3 : 2;
  return [...files].sort((a, b) => rank(a) - rank(b));
}
