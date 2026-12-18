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
/** Set by the first unlockAudio() (▶ or the parent's "Test dźwięku"); see installAudioAutoResume. */
let unlocked = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * Returns the app's single AudioContext, creating it on first use. Never throws: without Web Audio,
 * or when the constructor throws (e.g. NotSupportedError), it returns null and the state becomes
 * "unsupported" - the app then works silently, and the tap handler that calls it keeps going.
 * A failed constructor is not retried until the app restarts: the retry would come inside a tap,
 * and a slow constructor there would delay the reaction to it.
 */
export function getAudioContext(win: Window = window): AudioContext | null {
  if (context) return context;
  if (unsupported) return null;
  const audioWindow = win as AudioWindow;
  const Ctor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  try {
    if (Ctor) context = new Ctor({ latencyHint: 'interactive' });
  } catch {
    // Handled below like missing Web Audio.
  }
  if (!context) {
    unsupported = true;
    emit();
    return null;
  }
  context.addEventListener('statechange', emit);
  emit();
  return context;
}

export function getAudioState(): AudioState {
  if (context) return context.state;
  return unsupported ? 'unsupported' : 'suspended';
}

/**
 * True once the single AudioContext exists (or Web Audio turned out to be missing): a tap can no
 * longer end up waiting for the slow first `new AudioContext()`. The Start screen shows ▶ only then.
 */
export function isAudioPrepared(): boolean {
  return context !== null || unsupported;
}

export function subscribeAudioState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: current AudioContext state, re-rendering on changes. */
export function useAudioState(): AudioState {
  return useSyncExternalStore(subscribeAudioState, getAudioState, getAudioState);
}

export type AudioSessionType = 'playback' | 'play-and-record';

/**
 * Sets the iOS/iPadOS audio session type. "playback" keeps our sound audible in silent mode; the
 * recorder switches to "play-and-record" while the microphone is open and back afterwards.
 * No-op where the Audio Session API does not exist.
 */
export function setAudioSessionType(type: AudioSessionType, nav: Navigator = navigator): void {
  const session = (nav as AudioSessionNavigator).audioSession;
  if (!session || session.type === type) return;
  try {
    session.type = type;
  } catch {
    // Unsupported value: keep the current one.
  }
}

function configureAudioSession(nav: Navigator): void {
  setAudioSessionType('playback', nav);
}

/**
 * Sets the audio session type and creates the app's single AudioContext ahead of the first tap.
 * Why: in a freshly launched Chromium the first `new AudioContext()` blocks the main thread for
 * well over 100 ms; inside the tap's click handler that alone broke SPEC §9 (reaction to a touch
 * < 100 ms). Created earlier, the tap (unlockAudio) only resumes it and plays the silent buffer.
 * Call it after the first paint (the Start screen runs it one frame after mounting), never at
 * module load or straight from a mount effect, which can run before the first paint: either
 * would delay that paint instead. The Start screen shows ▶ only after it has run: a tap on ▶
 * while the constructor blocks the main thread would wait for it.
 * It never calls resume() or starts a source: both need user activation, so until the tap the
 * context is normally "suspended" (Chrome may let an installed app start it at once). Chrome may
 * log a console warning that the AudioContext "was not allowed to start" - expected and harmless.
 * It does not unlock audio either: until unlockAudio() runs, touches elsewhere leave the context
 * alone (installAudioAutoResume).
 * Idempotent and never throws; without Web Audio, or when the constructor throws, the state
 * becomes "unsupported".
 */
export function prepareAudio(win: Window = window): void {
  configureAudioSession(win.navigator);
  getAudioContext(win);
}

/**
 * Unlocks audio output. MUST be called synchronously inside a click/pointerup handler:
 * resume() and the silent buffer start before the first await.
 * Only ▶ on the Start screen and the parent's "Test dźwięku" call it. From the first call on,
 * installAudioAutoResume may resume the context by itself.
 */
export function unlockAudio(win: Window = window): Promise<AudioState> {
  unlocked = true;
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

/** How long the watchdog waits for `currentTime` to move (WebKit 263627). */
export const FROZEN_CHECK_MS = 300;

/**
 * iOS suspends or "interrupts" the context when the app goes to the background, during calls
 * or Siri. Resume it as soon as we are visible again and on the next tap.
 * Does nothing until the first unlockAudio(): the context exists before ▶ (prepareAudio), and
 * resuming it on any touch (e.g. the parent releasing the padlock) could start the iPad's
 * non-mixable "playback" audio session and stop other apps' audio before the child tapped ▶.
 * Watchdog: after returning to the foreground a context can stay "running" with a frozen
 * currentTime and no sound (WebKit 263627); suspend() + resume() restarts its output.
 */
export function installAudioAutoResume(doc: Document = document): () => void {
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const tryResume = () => {
    if (!unlocked || !context) return;
    const state = context.state;
    if (state === 'suspended' || state === 'interrupted') {
      context.resume().catch(() => undefined);
    }
  };
  const checkFrozen = () => {
    const ctx = context;
    if (!unlocked || !ctx || ctx.state !== 'running') return;
    const before = ctx.currentTime;
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (context !== ctx || ctx.state !== 'running' || ctx.currentTime !== before) return;
      ctx
        .suspend()
        .then(() => ctx.resume())
        .catch(() => undefined);
    }, FROZEN_CHECK_MS);
  };
  const onVisibilityChange = () => {
    if (doc.visibilityState !== 'visible') return;
    tryResume();
    checkFrozen();
  };
  doc.addEventListener('visibilitychange', onVisibilityChange);
  doc.addEventListener('pointerup', tryResume, true);
  doc.addEventListener('touchend', tryResume, true);
  return () => {
    clearTimeout(watchdog);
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
  unlocked = false;
  listeners.clear();
}
