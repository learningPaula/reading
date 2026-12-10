import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';
import { createIdbRepository } from './storage/idbRepository';
import { RepositoryContext } from './storage/repositoryContext';

installGestureGuards(document);
installAudioAutoResume(document);

// Opened at start, so migrations run before the child taps ▶ (CLAUDE.md: version change at start).
const repository = createIdbRepository();
void repository.open();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <RepositoryContext.Provider value={repository}>
      <PwaProvider>
        <App />
      </PwaProvider>
    </RepositoryContext.Provider>
  </StrictMode>,
);
