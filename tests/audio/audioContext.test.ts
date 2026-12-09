import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAudioForTests,
  getAudioState,
  installAudioAutoResume,
  prepareAudio,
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
  it('resumes an interrupted context on the next tap and when the app becomes visible', async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    await unlockAudio(fakeAudioWindow());
    const ctx = FakeAudioContext.instances[0]!;
    const uninstall = installAudioAutoResume(document);

    ctx.setState('interrupted');
    document.dispatchEvent(new Event('pointerup'));
    expect(ctx.resume).toHaveBeenCalledTimes(2);

    ctx.setState('suspended');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.resume).toHaveBeenCalledTimes(3);

    uninstall();
    ctx.setState('suspended');
    document.dispatchEvent(new Event('pointerup'));
    expect(ctx.resume).toHaveBeenCalledTimes(3);
  });
});

describe('playChime', () => {
  it('plays only when the context is running', async () => {
    expect(playChime()).toBe(false);
    await unlockAudio(fakeAudioWindow());
    expect(playChime()).toBe(true);
    expect(FakeAudioContext.instances[0]!.createOscillator).toHaveBeenCalledTimes(2);
  });
});
