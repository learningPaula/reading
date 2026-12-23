import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  PrecacheController,
  PrecacheRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { inStages } from '../config/precache';
import { deleteOthers } from './stored';

/**
 * The service worker: sw.js, a name that never changes (CLAUDE.md). It is what the plugin would
 * generate with Workbox, except that it asks for many files at the same time and never deletes the
 * files of a newer version.
 */
declare const self: ServiceWorkerGlobalScope & {
  /** The build puts the list of files here (vite.config.ts). */
  readonly __WB_MANIFEST: PrecacheEntry[];
};

const files = self.__WB_MANIFEST;

function precache(part: PrecacheEntry[]): PrecacheController {
  const controller = new PrecacheController();
  controller.addToCacheList(part);
  return controller;
}

/** Workbox stores the files of a controller one after another, so every part has its own one. */
async function store(event: ExtendableEvent): Promise<void> {
  for (const stage of inStages(files)) {
    await Promise.all(stage.map((part) => precache(part).install(event)));
  }
}

const app = precache(files);

async function cleanUp({ registration }: ServiceWorkerGlobalScope): Promise<void> {
  const cache = await caches.open(app.strategy.cacheName);
  const own = new Set(app.getURLsToCacheKeys().values());
  await deleteOthers(cache, own, () => Boolean(registration.installing ?? registration.waiting));
}

// "prompt" mode: a new version waits until it is told not to (src/pwa/updates.ts)
self.addEventListener('message', ({ data }: { data?: { type?: string } }) => {
  if (data?.type === 'SKIP_WAITING') void self.skipWaiting();
});
// The first installed version takes over the page it was installed from: the app works offline at
// once, without being reopened.
clientsClaim();
self.addEventListener('install', (event) => event.waitUntil(store(event)));
self.addEventListener('activate', (event) => event.waitUntil(cleanUp(self)));
cleanupOutdatedCaches();

// The app is opened at the address of its folder. NavigationRoute answers it, and when the stored
// page is gone, it takes the one that the server has now. The precache route would take only the
// page of its own version (`integrity`), and after a release there is none. (Empty and not missing:
// without the option it is index.html.)
registerRoute(new PrecacheRoute(app, { directoryIndex: '' }));
registerRoute(new NavigationRoute(app.createHandlerBoundToURL('index.html')));
