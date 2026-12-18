import { vi } from 'vitest';

/** Minimal Web Audio stand-in: records calls and lets tests drive `state`. */
export class FakeAudioContext extends EventTarget {
  static instances: FakeAudioContext[] = [];
  state: string = 'suspended';
  readonly sampleRate = 44100;
  currentTime = 0;
  readonly destination = {};
  readonly startedSources: unknown[] = [];

  constructor() {
    super();
    FakeAudioContext.instances.push(this);
  }

  resume = vi.fn(() => {
    this.setState('running');
    return Promise.resolve();
  });

  suspend = vi.fn(() => {
    this.setState('suspended');
    return Promise.resolve();
  });

  createBuffer = vi.fn(() => ({}));

  createBufferSource = vi.fn(() => {
    const source = {
      buffer: null as unknown,
      connect: vi.fn(),
      start: vi.fn(() => this.startedSources.push(source)),
    };
    return source;
  });

  createOscillator = vi.fn(() => ({
    type: 'sine',
    frequency: { value: 0 },
    connect: vi.fn((node: unknown) => node),
    start: vi.fn(),
    stop: vi.fn(),
  }));

  createGain = vi.fn(() => ({
    gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn((node: unknown) => node),
  }));

  setState(state: string): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

export function fakeAudioWindow(audioSession?: { type: string }): Window {
  return {
    AudioContext: FakeAudioContext,
    navigator: { audioSession },
  } as unknown as Window;
}
