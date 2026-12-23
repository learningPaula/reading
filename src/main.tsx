import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { AudioServicesContext, createAudioServices } from './audio/audioServices';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';
import { forgetVersions, whatIsStored } from './pwa/stored';
import { createUpdates } from './pwa/updates';
import { createIdbRepository } from './storage/idbRepository';
import { RepositoryContext } from './storage/repositoryContext';
import { CONTENT_INDEX, createAppRunnerDeps, RunnerDepsContext } from './session/runnerDeps';
import { applyStoredVolume } from './session/settings';
import { createWordStore, WordStoreContext } from './session/wordStore';

installGestureGuards(document);
installAudioAutoResume(document);

// Opened at start, so migrations run before the child taps ▶ (CLAUDE.md: version change at start).
const repository = createIdbRepository();
void repository.open();
const audio = createAudioServices(repository);
void audio.recordings.refresh().catch(() => undefined);
void applyStoredVolume(repository, audio.player).catch(() => undefined);
const words = createWordStore(repository, CONTENT_INDEX, audio.recordings);
void words.load().catch(() => undefined);
const runnerDeps = createAppRunnerDeps(repository, audio.recordings, words);
const appAddress = new URL(import.meta.env.BASE_URL, window.location.href).href;
// `npm run dev` has no sw.js; plain http:// and Lockdown Mode have no service workers.
const updates = createUpdates(
  import.meta.env.PROD && 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  {
    url: `${import.meta.env.BASE_URL}sw.js`,
    scope: import.meta.env.BASE_URL,
    whatIsStored: () => whatIsStored(caches, appAddress, __BUILD_DATE__),
    forgetVersions: () => forgetVersions(caches, appAddress),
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
        <WordStoreContext.Provider value={words}>
          <RunnerDepsContext.Provider value={runnerDeps}>
            <PwaProvider updates={updates}>
              <App />
            </PwaProvider>
          </RunnerDepsContext.Provider>
        </WordStoreContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>
  </StrictMode>,
);
