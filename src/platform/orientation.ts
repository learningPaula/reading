type LockableOrientation = { lock?: (orientation: 'landscape') => Promise<void> };

/**
 * Best effort: works on Android Chrome only when fullscreen or installed with display
 * "fullscreen", and Android 16+ tablets may still rotate after lock() resolves. iOS/iPadOS has
 * no lock() at all (calling it would throw, hence the typeof check). The portrait overlay
 * (RotateOverlay) is therefore always present.
 */
export async function tryLockLandscape(win: Window = window): Promise<boolean> {
  const orientation = win.screen?.orientation as LockableOrientation | undefined;
  if (typeof orientation?.lock !== 'function') return false;
  try {
    await orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}
