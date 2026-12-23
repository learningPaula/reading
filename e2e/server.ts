import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';

const DIST = new URL('../dist/', import.meta.url);
/** The base path of the build under test (playwright.config.ts). */
const BASE = '/czytanie/';
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
};

/** The app's JavaScript and its styles. Here both have other names in every version. */
const HASHED = /assets\/(?:v\d+-)?index-[\w-]+\.(?:js|css)/g;

/** A server of its own for one test: it can go away, lose a file or release a new version. */
export class BuildServer {
  online = true;
  /** This file cannot be downloaded (weak Wi-Fi, not yet on the CDN). */
  broken: string | null = null;
  /** The CDN still has this file of the first version. */
  stale: string | null = null;
  /** The answer for this file waits until it is another one, so the download does not end. */
  held: string | null = null;
  /** The files in the order in which they were asked for. */
  readonly asked: string[] = [];
  /** Changes a text file of the build on its way out. */
  change: (path: string, text: string) => string = (_, text) => text;
  #release: { version: number; title: string } | null = null;
  readonly #server: Server;

  private constructor() {
    this.#server = createServer((request, response) => {
      if (!this.online) {
        request.socket.destroy();
        return;
      }
      const { pathname } = new URL(request.url ?? '/', 'http://localhost');
      const path = decodeURIComponent(pathname).slice(BASE.length) || 'index.html';
      this.asked.push(path);
      this.#read(pathname, path).then(
        (body) =>
          response
            .writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain' })
            .end(body),
        () => response.writeHead(404).end(),
      );
    });
  }

  static async start(): Promise<BuildServer> {
    const server = new BuildServer();
    await new Promise<void>((resolve) => server.#server.listen(0, '127.0.0.1', resolve));
    return server;
  }

  get url(): string {
    return `http://localhost:${String((this.#server.address() as AddressInfo).port)}${BASE}`;
  }

  /** The next version: another title, icon and styles and, as always, another bundle. */
  release(title: string): void {
    this.#release = { version: (this.#release?.version ?? 1) + 1, title };
  }

  async #read(pathname: string, path: string): Promise<Buffer | string> {
    while (path === this.held) await new Promise((resolve) => setTimeout(resolve, 50));
    if (!pathname.startsWith(BASE) || path === this.broken) throw new Error('not served');
    const original = path.replace(/^assets\/v\d+-/, 'assets/');
    // the ones of an older version are gone, as they are on GitHub Pages
    if (this.#renamed(original) !== path) throw new Error('not in this version');
    const file = await readFile(new URL(original, DIST));
    if (!/\.(html|js|webmanifest)$/.test(path) || path === this.stale) return file;
    return this.change(path, await this.#released(path, file.toString()));
  }

  #renamed(text: string): string {
    if (!this.#release) return text;
    const { version } = this.#release;
    return text.replace(HASHED, (name) => name.replace('/', `/v${String(version)}-`));
  }

  async #released(path: string, text: string): Promise<string> {
    if (!this.#release) return text;
    const { version, title } = this.#release;
    if (path === 'index.html') {
      return this.#renamed(text).replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
    }
    // Built later: the time is in the bundle and in the list. ("v2-2026-…" is greater than "2026-…")
    const time = await readFile(new URL('version.txt', DIST), 'utf8');
    const later = this.#renamed(text).replaceAll(time, `v${String(version)}-${time}`);
    if (path !== 'sw.js') return later;
    const page = await readFile(new URL('index.html', DIST), 'utf8');
    const checksum = createHash('sha256').update(await this.#released('index.html', page));
    return later
      .replace(
        /"revision":"([^"]+","url":"(?:index\.html|icon\.svg)")/g,
        `"revision":"v${String(version)}-$1`,
      )
      .replace(/"integrity":"[^"]+"/, `"integrity":"sha256-${checksum.digest('base64')}"`);
  }

  close(): void {
    this.held = null;
    this.#server.closeAllConnections();
    this.#server.close();
  }
}
