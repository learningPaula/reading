import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAudioForTests,
  getAudioState,
  installAudioAutoResume,
  isAudioPrepared,
  FROZEN_CHECK_MS,
  prepareAudio,
  setAudioSessionType,
  subscribeAudioState,
  unlockAudio,
} from '../../src/audio/audioContext';
import { playChime } from '../../src/audio/chime';
import { FakeAudioContext, fakeAudioWindow } from './fakeAudioContext';

beforeEach(() => {
  __resetAudioForTests();
  FakeAudioContext.instances = [];
});

describe('unlockAudio', () => {
  it('creates one context, plays a silent buffer and resumes it', async () => {
    const win = fakeAudioWindow();
    await expect(unlockAudio(win)).resolves.toBe('running');
    await unlockAudio(win);
    expect(FakeAudioContext.instances).toHaveLength(1);
    const ctx = FakeAudioContext.instances[0]!;
    expect(ctx.startedSources.length).toBeGreaterThanOrEqual(1);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(getAudioState()).toBe('running');
  });

  it('calls resume() synchronously, before any await (user activation)', () => {
    void unlockAudio(fakeAudioWindow());
    expect(FakeAudioContext.instances[0]!.resume).toHaveBeenCalledTimes(1);
  });

  it('asks iOS to treat our sound as playback (plays when the device is silenced)', async () => {
    const audioSession = { type: 'auto' };
    await unlockAudio(fakeAudioWindow(audioSession));
    expect(audioSession.type).toBe('playback');
  });

  it('reports unsupported when Web Audio is missing', async () => {
    await expect(unlockAudio({ navigator: {} } as unknown as Window)).resolves.toBe('unsupported');
  });
});

describe('prepareAudio (before the first tap, SPEC §9: reaction < 100 ms)', () => {
  it('creates the single context up front, and the tap reuses it', async () => {
    const win = fakeAudioWindow();
    prepareAudio(win);
    expect(FakeAudioContext.instances).toHaveLength(1);
    await expect(unlockAudio(win)).resolves.toBe('running');
    expect(FakeAudioContext.instances).toHaveLength(1);
    const ctx = FakeAudioContext.instances[0]!;
    expect(ctx.startedSources).toHaveLength(1);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
  });

  it('creates one context when called again (Start screen shown again after the parent panel)', () => {
    const win = fakeAudioWindow();
    prepareAudio(win);
    prepareAudio(win);
    expect(FakeAudioContext.instances).toHaveLength(1);
  });

  it('asks iOS to treat our sound as playback before the first sound', () => {
    const audioSession = { type: 'auto' };
    prepareAudio(fakeAudioWindow(audioSession));
    expect(audioSession.type).toBe('playback');
  });

  it('never resumes the context or starts a source: both need user activation', () => {
    prepareAudio(fakeAudioWindow());
    const ctx = FakeAudioContext.instances[0]!;
    expect(ctx.resume).not.toHaveBeenCalled();
    expect(ctx.createBufferSource).not.toHaveBeenCalled();
    expect(ctx.startedSources).toHaveLength(0);
    expect(getAudioState()).toBe('suspended');
  });

  it('reports unsupported when Web Audio is missing, without throwing', () => {
    expect(() => prepareAudio({ navigator: {} } as unknown as Window)).not.toThrow();
    expect(getAudioState()).toBe('unsupported');
  });
});

describe('an AudioContext constructor that throws (e.g. NotSupportedError)', () => {
  let attempts: number;
  class RefusingAudioContext {
    constructor() {
      attempts += 1;
      throw new DOMException('refused', 'NotSupportedError');
    }
  }
  const refusingWindow = () =>
    ({ AudioContext: RefusingAudioContext, navigator: {} }) as unknown as Window;
  beforeEach(() => {
    attempts = 0;
  });

  it('counts as missing Web Audio: nothing throws and ▶ can appear', async () => {
    const win = refusingWindow();
    expect(() => prepareAudio(win)).not.toThrow();
    expect(getAudioState()).toBe('unsupported');
    expect(isAudioPrepared()).toBe(true);
    await expect(unlockAudio(win)).resolves.toBe('unsupported');
  });

  it('is not retried inside the tap, where a slow constructor would delay the reaction', async () => {
    const win = refusingWindow();
    prepareAudio(win);
    await unlockAudio(win);
    expect(attempts).toBe(1);
  });

  it('notifies listeners, so the screen shows the unsupported state', () => {
    const listener = vi.fn();
    subscribeAudioState(listener);
    prepareAudio(refusingWindow());
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('isAudioPrepared (the Start screen shows ▶ only then)', () => {
  it('is false until the context exists, then true', () => {
    expect(isAudioPrepared()).toBe(false);
    prepareAudio(fakeAudioWindow());
    expect(isAudioPrepared()).toBe(true);
  });

  it('is true once a tap has created the context', async () => {
    await unlockAudio(fakeAudioWindow());
    expect(isAudioPrepared()).toBe(true);
  });

  it('is true when Web Audio is missing: there is no constructor left to wait for', () => {
    prepareAudio({ navigator: {} } as unknown as Window);
    expect(isAudioPrepared()).toBe(true);
  });
});

describe('state subscription', () => {
  it('notifies listeners when Web Audio turns out to be missing', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAudioState(listener);
    await unlockAudio({ navigator: {} } as unknown as Window);
    unsubscribe();
    expect(listener).toHaveBeenCalled();
    expect(getAudioState()).toBe('unsupported');
  });

  it('notifies listeners on creation and state changes', async () => {
    const seen: string[] = [];
    const unsubscribe = subscribeAudioState(() => seen.push(getAudioState()));
    await unlockAudio(fakeAudioWindow());
    FakeAudioContext.instances[0]!.setState('interrupted');
    unsubscribe();
    expect(seen).toContain('running');
    expect(seen.at(-1)).toBe('interrupted');
  });
});

describe('installAudioAutoResume', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('does nothing before the first unlock: a touch elsewhere never starts the audio session', () => {
    // The context exists before ▶ (prepareAudio). Resuming it on any touch, e.g. the parent
    // releasing the padlock, could start the non-mixable "playback" session on the iPad and stop
    // other apps' audio before the child ever tapped ▶.
    prepareAudio(fakeAudioWindow());
    const ctx = FakeAudioContext.instances[0]!;
    const uninstall = installAudioAutoResume(document);

    document.dispatchEvent(new Event('pointerup'));
    document.dispatchEvent(new Event('touchend'));
    document.dispatchEvent(new Event('visibilitychange'));
    uninstall();

    expect(ctx.resume).not.toHaveBeenCalled();
    expect(getAudioState()).toBe('suspended');
  });

  it('after unlockAudio(), resumes an interrupted context on the next tap and when visible', async () => {
    const win = fakeAudioWindow();
    prepareAudio(win);
    const ctx = FakeAudioContext.instances[0]!;
    const uninstall = installAudioAutoResume(document);
    await unlockAudio(win);
    expect(ctx.resume).toHaveBeenCalledTimes(1);

    ctx.setState('interrupted');
    document.dispatchEvent(new Event('pointerup'));
    expect(ctx.resume).toHaveBeenCalledTimes(2);

    ctx.setState('interrupted');
    document.dispatchEvent(new Event('touchend'));
    expect(ctx.resume).toHaveBeenCalledTimes(3);

    ctx.setState('suspended');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resume).toHaveBeenCalledTimes(4);

    uninstall();
    ctx.setState('suspended');
    document.dispatchEvent(new Event('pointerup'));
    expect(ctx.resume).toHaveBeenCalledTimes(4);
  });
});

describe('audio watchdog (WebKit 263627)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  async function unlockedContext() {
    const win = fakeAudioWindow();
    prepareAudio(win);
    await unlockAudio(win);
    return FakeAudioContext.instances[0]!;
  }

  it('restarts a running context whose clock stands still after returning', async () => {
    const ctx = await unlockedContext();
    const uninstall = installAudioAutoResume(document);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(FROZEN_CHECK_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(ctx.state).toBe('running');
    uninstall();
    vi.useRealTimers();
  });

  it('leaves a context alone when its clock moves', async () => {
    const ctx = await unlockedContext();
    const uninstall = installAudioAutoResume(document);
    document.dispatchEvent(new Event('visibilitychange'));
    ctx.currentTime = 0.3;
    vi.advanceTimersByTime(FROZEN_CHECK_MS);
    expect(ctx.suspend).not.toHaveBeenCalled();
    uninstall();
    vi.useRealTimers();
  });

  it('does nothing before the first unlock', () => {
    prepareAudio(fakeAudioWindow());
    const ctx = FakeAudioContext.instances[0]!;
    ctx.setState('running');
    const uninstall = installAudioAutoResume(document);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(FROZEN_CHECK_MS);
    expect(ctx.suspend).not.toHaveBeenCalled();
    uninstall();
    vi.useRealTimers();
  });
});

describe('setAudioSessionType', () => {
  it('switches the iOS audio session and ignores a missing API', () => {
    const audioSession = { type: 'playback' };
    const nav = { audioSession } as unknown as Navigator;
    setAudioSessionType('play-and-record', nav);
    expect(audioSession.type).toBe('play-and-record');
    setAudioSessionType('playback', nav);
    expect(audioSession.type).toBe('playback');
    expect(() => setAudioSessionType('playback', {} as Navigator)).not.toThrow();
  });
});

describe('playChime', () => {
  it('plays only when the context is running', async () => {
    const win = fakeAudioWindow();
    prepareAudio(win);
    expect(playChime()).toBe(false);
    await unlockAudio(win);
    expect(playChime()).toBe(true);
    expect(FakeAudioContext.instances[0]!.createOscillator).toHaveBeenCalledTimes(2);
  });

  it('does nothing without Web Audio (jsdom has none)', () => {
    expect(playChime()).toBe(false);
  });
});
