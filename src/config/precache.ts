/** The file that is stored last. It is there only for its revision (see below). */
export const VERSION_FILE = 'version.txt';

interface PrecachedFile {
  url: string;
  revision: string | null;
  integrity?: string;
}

/**
 * The list of files in sw.js. They are stored in this order (see also `inStages`), and that can break
 * off anywhere.
 *
 * - The bundle comes first and version.txt last: with both of them a version is complete, and
 *   nothing of it was lost meanwhile (src/pwa/stored.ts).
 * - The styles and the page come right behind the bundle. Half of a version can be in use
 *   (src/pwa/updates.ts), and there the page would be blank without its bundle, and a mess without
 *   its styles.
 * - The page is stored only when it is the one of this build (`integrity`); otherwise the download
 *   fails, and the next check tries again. When a release comes out at that very moment, or the
 *   server's cache still has the page before it, the tablet would keep a page that asks for the
 *   bundle of another version: a blank screen until the next release.
 * - The revision of version.txt is "<time of the build> <bundle>". Workbox stores a file under an
 *   address that ends with its revision, so the page can read there which versions the tablet has,
 *   and which of them are newer than itself. The text of a stored file would not do: it can be the
 *   one of another version, too.
 *
 * (The plugin adds manifest.webmanifest at the very end.)
 */
export function precacheList<File extends PrecachedFile>(
  files: readonly File[],
  build: { time: string; pageIntegrity: string },
): File[] {
  const [bundle, ...others] = files.filter(({ url }) => url.endsWith('.js'));
  if (!bundle || others.length > 0) throw new Error('Precache list: exactly one bundle expected');
  const rank = ({ url }: File) => {
    if (url === bundle.url) return 0;
    if (url.endsWith('.css')) return 1;
    if (url === 'index.html') return 2;
    return url === VERSION_FILE ? 4 : 3;
  };
  return files
    .map((file) => {
      if (file.url === 'index.html') return { ...file, integrity: build.pageIntegrity };
      if (file.url === VERSION_FILE) return { ...file, revision: `${build.time} ${bundle.url}` };
      return file;
    })
    .sort((a, b) => rank(a) - rank(b));
}

/**
 * So many files are asked for at the same time. One after another they took minutes: GitHub Pages
 * needs up to 0.2 s for a file, and there are over 800.
 */
export const AT_ONCE = 8;

/**
 * The list in stages. The parts of a stage are stored side by side, the files of a part one after
 * another. A stage begins when the one before it is complete, so the bundle, the styles and the page
 * are still the first files of a version, and version.txt is still the last one.
 */
export function inStages<File extends { url: string }>(files: readonly File[]): File[][][] {
  const start = files.findIndex(({ url }) => url === 'index.html') + 1;
  const end = files.findIndex(({ url }) => url === VERSION_FILE);
  const between = files.slice(start, end);
  const parts = Array.from({ length: AT_ONCE }, (_, part) =>
    between.filter((_, i) => i % AT_ONCE === part),
  );
  return [[files.slice(0, start)], parts, [files.slice(end)]];
}
