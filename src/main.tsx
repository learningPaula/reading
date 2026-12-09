import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';

installGestureGuards(document);
installAudioAutoResume(document);

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <PwaProvider>
      <App />
    </PwaProvider>
  </StrictMode>,
);
