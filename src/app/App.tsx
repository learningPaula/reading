import { useState } from 'react';
import { ParentScreen } from '../screens/parent/ParentScreen';
import { StartScreen } from '../screens/StartScreen';
import styles from './App.module.css';
import { RotateOverlay } from './RotateOverlay';

type Screen = 'start' | 'parent';

/** Screens are plain state: no router and no URL paths (works on GitHub Pages without rewrites). */
export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  return (
    <div className={styles.app}>
      {screen === 'start' && <StartScreen onOpenParent={() => setScreen('parent')} />}
      {screen === 'parent' && <ParentScreen onClose={() => setScreen('start')} />}
      <RotateOverlay />
    </div>
  );
}
