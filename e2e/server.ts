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

/** The app's JavaScript. Its name is another one in every version. */
const BUNDLE = /assets\/(?:v\d+-)?index-[\w-]+\.js/g;

/** A server of its own for one test: it can go away, lose a file or release a new version. */
export class BuildServer {
  online = true;
  /** This file cannot be downloaded (weak Wi-Fi, not yet on the CDN). */
  broken: string | null = null;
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

  /** The next version: another title and icon and, as always, another bundle. */
  release(title: string): void {
    this.#release = { version: (this.#release?.version ?? 1) + 1, title };
  }

  async #read(pathname: string, path: string): Promise<Buffer | string> {
    if (!pathname.startsWith(BASE) || path === this.broken) throw new Error('not served');
    const original = path.replace(/^assets\/v\d+-/, 'assets/');
    // the bundle of an older version is gone, as it is on GitHub Pages
    if (this.#renamed(original) !== path) throw new Error('not in this version');
    const file = await readFile(new URL(original, DIST));
    if (!/\.(html|js|webmanifest|txt)$/.test(path)) return file;
    return this.change(path, this.#released(path, file.toString()));
  }

  #renamed(text: string): string {
    if (!this.#release) return text;
    const { version } = this.#release;
    return text.replace(BUNDLE, (name) => name.replace('/', `/v${String(version)}-`));
  }

  #released(path: string, text: string): string {
    if (!this.#release) return text;
    const { version, title } = this.#release;
    if (path === 'index.html') {
      return this.#renamed(text).replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
    }
    if (path === 'version.txt') return this.#renamed(text);
    if (path !== 'sw.js') return text;
    return this.#renamed(text).replace(
      /(url:"(?:index\.html|icon\.svg|version\.txt)",revision:")/g,
      `$1v${String(version)}-`,
    );
  }

  close(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}
