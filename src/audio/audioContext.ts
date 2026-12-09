import { useSyncExternalStore } from 'react';

export type AudioState = 'suspended' | 'running' | 'interrupted' | 'closed' | 'unsupported';

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext;
type AudioWindow = Window & {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
};
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

let context: AudioContext | null = null;
let unsupported = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Returns the app's single AudioContext, creating it on first use (null without Web Audio). */
export function getAudioContext(win: Window = window): AudioContext | null {
  if (context) return context;
  const audioWindow = win as AudioWindow;
  const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  if (!Ctor) {
    if (!unsupported) {
      unsupported = true;
      emit();
    }
    return null;
  }
  context = new Ctor({ latencyHint: 'interactive' });
  context.addEventListener('statechange', emit);
  emit();
  return context;
}

export function getAudioState(): AudioState {
  if (context) return context.state;
  return unsupported ? 'unsupported' : 'suspended';
}

export function subscribeAudioState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: current AudioContext state, re-rendering on changes. */
export function useAudioState(): AudioState {
  return useSyncExternalStore(subscribeAudioState, getAudioState, getAudioState);
}

/**
 * Ask iOS/iPadOS Safari to treat our sound as media playback, so it is audible even when the
 * device is in silent mode. No-op where the Audio Session API does not exist.
 */
function configureAudioSession(nav: Navigator): void {
  const session = (nav as AudioSessionNavigator).audioSession;
  if (!session || session.type === 'playback') return;
  try {
    session.type = 'playback';
  } catch {
    // Unsupported value: keep the default.
  }
}

/**
 * Unlocks audio output. MUST be called synchronously inside a click/pointerup handler:
 * resume() and the silent buffer start before the first await.
 */
export function unlockAudio(win: Window = window): Promise<AudioState> {
  configureAudioSession(win.navigator);
  const ctx = getAudioContext(win);
  if (!ctx) return Promise.resolve('unsupported');
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  source.connect(ctx.destination);
  source.start(0);
  if (ctx.state === 'running') return Promise.resolve('running');
  return ctx.resume().then(
    () => getAudioState(),
    () => getAudioState(),
  );
}

/**
 * iOS suspends or "interrupts" the context when the app goes to the background, during calls
 * or Siri. Resume it as soon as we are visible again and on the next tap.
 * Etap 3 (audio module) adds a watchdog for contexts stuck in "running" with a frozen
 * currentTime (WebKit 263627; suspend() + resume() restarts output, else recreate the context).
 */
export function installAudioAutoResume(doc: Document = document): () => void {
  const tryResume = () => {
    if (!context) return;
    const state = context.state;
    if (state === 'suspended' || state === 'interrupted') {
      context.resume().catch(() => undefined);
    }
  };
  const onVisibilityChange = () => {
    if (doc.visibilityState === 'visible') tryResume();
  };
  doc.addEventListener('visibilitychange', onVisibilityChange);
  doc.addEventListener('pointerup', tryResume, true);
  doc.addEventListener('touchend', tryResume, true);
  return () => {
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    doc.removeEventListener('pointerup', tryResume, true);
    doc.removeEventListener('touchend', tryResume, true);
  };
}

/** Test helper: forget the singleton. */
export function __resetAudioForTests(): void {
  context?.removeEventListener('statechange', emit);
  context = null;
  unsupported = false;
  listeners.clear();
}
