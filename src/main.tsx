import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { AudioServicesContext, createAudioServices } from './audio/audioServices';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';
import { createUpdates } from './pwa/updates';
import { createIdbRepository } from './storage/idbRepository';
import { RepositoryContext } from './storage/repositoryContext';
import { createAppRunnerDeps, RunnerDepsContext } from './session/runnerDeps';
import { applyStoredVolume } from './session/settings';

installGestureGuards(document);
installAudioAutoResume(document);

// Opened at start, so migrations run before the child taps ▶ (CLAUDE.md: version change at start).
const repository = createIdbRepository();
void repository.open();
const audio = createAudioServices(repository);
void audio.recordings.refresh().catch(() => undefined);
void applyStoredVolume(repository, audio.player).catch(() => undefined);
const runnerDeps = createAppRunnerDeps(repository, audio.recordings);
// `npm run dev` has no sw.js; plain http:// and Lockdown Mode have no service workers.
const updates = createUpdates(
  import.meta.env.PROD && 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  {
    url: `${import.meta.env.BASE_URL}sw.js`,
    scope: import.meta.env.BASE_URL,
    // The page, the manifest and the bundle that is running here. Workbox stores one file after
    // another, and the manifest is the last one of the list. A stored address can end with a
    // revision; the name of the bundle is different in every version.
    whatIsStored: async () => {
      const [page, manifest, bundle] = await Promise.all(
        [
          `${import.meta.env.BASE_URL}index.html`,
          `${import.meta.env.BASE_URL}manifest.webmanifest`,
          import.meta.url,
        ].map((file) => caches.match(file, { ignoreSearch: true })),
      );
      if (!page || !manifest) return 'none';
      return bundle ? 'own' : 'other';
    },
    reload: () => window.location.reload(),
    isOnline: () => navigator.onLine,
  },
);

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={audio}>
        <RunnerDepsContext.Provider value={runnerDeps}>
          <PwaProvider updates={updates}>
            <App />
          </PwaProvider>
        </RunnerDepsContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>
  </StrictMode>,
);
