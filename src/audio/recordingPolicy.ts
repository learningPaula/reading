import type { DisplayMode } from '../platform/display';
import type { Platform } from '../platform/platform';

/**
 * G22: on iOS/iPadOS a home-screen app has storage of its own, separate from Safari, so a take
 * recorded in a Safari tab would never reach the installed app. Recording there is blocked;
 * development builds (`import.meta.env.DEV`) may record anywhere.
 */
export function isRecordingBlocked(
  platform: Platform,
  displayMode: DisplayMode,
  dev: boolean,
): boolean {
  return platform === 'ios' && displayMode === 'browser' && !dev;
}
