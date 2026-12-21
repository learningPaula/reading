import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { AudioServicesContext, createAudioServices } from './audio/audioServices';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';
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

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={audio}>
        <RunnerDepsContext.Provider value={runnerDeps}>
          <PwaProvider>
            <App />
          </PwaProvider>
        </RunnerDepsContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>
  </StrictMode>,
);
