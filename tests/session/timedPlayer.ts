import type { AudioPlayer, PlayableKey } from '../../src/audio/player';

/**
 * A player whose sounds take time (setTimeout, so fake timers drive it) and are interrupted like
 * the real one: a newer sound or stopAll() resolves the running call with 'stopped'.
 */
export function createTimedPlayer(msPerKey = 1000) {
  /** What was started, in order: [time, keys]. */
  const started: { at: number; keys: readonly PlayableKey[] }[] = [];
  /** Sounds that were cut before their end. */
  const cut: (readonly PlayableKey[])[] = [];
  let stop: (() => void) | null = null;

  const run = (keys: readonly PlayableKey[]) =>
    new Promise<'ended' | 'stopped'>((resolve) => {
      stop?.();
      started.push({ at: Date.now(), keys });
      const timer = setTimeout(() => {
        stop = null;
        resolve('ended');
      }, keys.length * msPerKey);
      stop = () => {
        clearTimeout(timer);
        stop = null;
        cut.push(keys);
        resolve('stopped');
      };
    });

  const player: AudioPlayer = {
    play: (key) => run([key]),
    playSequence: (keys) => run(keys),
    stopAll: () => stop?.(),
    preload: () => Promise.resolve(),
    forget: () => undefined,
    setVolume: () => undefined,
    missingKeys: () => new Set(),
    subscribeMissing: () => () => undefined,
  };
  return { player, started, cut, keys: () => started.map((s) => s.keys.join(' ')) };
}
