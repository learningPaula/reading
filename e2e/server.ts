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

/** A server of its own for one test: it can go away, lose a file or serve a changed build. */
export class BuildServer {
  online = true;
  /** This file cannot be downloaded (weak Wi-Fi, not yet on the CDN). */
  broken: string | null = null;
  /** Changes a text file of the build on its way out. */
  change: (path: string, text: string) => string = (_, text) => text;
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

  async #read(pathname: string, path: string): Promise<Buffer | string> {
    if (!pathname.startsWith(BASE) || path === this.broken) throw new Error('not served');
    const file = await readFile(new URL(path, DIST));
    return /\.(html|js|webmanifest)$/.test(path) ? this.change(path, file.toString()) : file;
  }

  close(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}
