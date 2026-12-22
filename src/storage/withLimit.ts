/** Database work takes milliseconds; WebKit was seen never to answer after quick restarts. */
export const DB_LIMIT_MS = 8000;

/** The promise, or a TimeoutError when the database does not answer: a dead end would show nothing. */
export async function withLimit<T>(work: Promise<T>, ms = DB_LIMIT_MS): Promise<T> {
  let timer = 0;
  const limit = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new DOMException('no answer', 'TimeoutError')), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    window.clearTimeout(timer);
  }
}
