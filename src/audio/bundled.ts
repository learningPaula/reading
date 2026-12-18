import type { AudioKey } from '../content/types';
import manifest from './bundled-audio.json';

/** One generated file: the text sent to TTS and the phonemes it produced (G20 review). */
export interface BundledAudioEntry {
  text: string;
  phonemes: string;
}

/** The manifest written by `npm run audio` (scripts/generate-audio.ts). */
export interface BundledAudioManifest {
  voice: string;
  files: Record<string, BundledAudioEntry>;
}

export const BUNDLED_MANIFEST: BundledAudioManifest = manifest;

/** Keys with a generated MP3 in public/audio/ (precached with the app). */
export const BUNDLED_AUDIO: ReadonlySet<AudioKey> = new Set(
  Object.keys(BUNDLED_MANIFEST.files) as AudioKey[],
);
