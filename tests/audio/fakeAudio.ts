/** Minimal fakes of the Web Audio objects the player and the recorder touch. */

export class FakeBuffer {
  readonly label: string;
  constructor(label: string) {
    this.label = label;
  }
}

export class FakeSource {
  buffer: FakeBuffer | null = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  connectedTo: unknown = null;
  connect(node: unknown) {
    this.connectedTo = node;
    return node;
  }
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
    this.onended?.();
  }
  /** The sound reached its end. */
  end() {
    this.onended?.();
  }
}

export class FakeGain {
  gain = { value: 1 };
  connectedTo: unknown = null;
  connect(node: unknown) {
    this.connectedTo = node;
    return node;
  }
}

export class FakeContext {
  state: AudioContextState | 'interrupted' = 'running';
  currentTime = 0;
  destination = { kind: 'destination' };
  sources: FakeSource[] = [];
  gains: FakeGain[] = [];
  /** Bytes whose first byte is 0xff fail to decode. */
  decoded: number[][] = [];
  resume = () => {
    this.state = 'running';
    return Promise.resolve();
  };
  suspend = () => {
    this.state = 'suspended';
    return Promise.resolve();
  };
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  decodeAudioData(bytes: ArrayBuffer) {
    const values = [...new Uint8Array(bytes)];
    this.decoded.push(values);
    if (values[0] === 0xff) return Promise.reject(new DOMException('bad', 'EncodingError'));
    return Promise.resolve(new FakeBuffer(String.fromCharCode(...values)));
  }
  asContext() {
    return this as unknown as AudioContext;
  }
}

export function bytes(text: string): ArrayBuffer {
  return Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer;
}

/** Lets pending promise callbacks run. */
export async function flush(times = 10) {
  for (let i = 0; i < times; i++) await Promise.resolve();
}
