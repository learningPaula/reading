/**
 * Normalises a deploy base path to the form Vite expects: "/" or "/segment/".
 * Accepts e.g. undefined, "", "/", "czytanie", "/czytanie", "/czytanie/" (GitHub's
 * actions/configure-pages reports "/repo" for project sites and "" for custom domains).
 */
export function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed === '' ? '/' : `/${trimmed}/`;
}
