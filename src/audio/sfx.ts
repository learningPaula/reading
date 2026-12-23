import { getAudioContext } from './audioContext';

export type SfxKind = 'success' | 'placed' | 'soft';

interface Note {
  hz: number;
  /** Seconds after the start. */
  at: number;
  length: number;
}

/** Synthesized, so no files and no licence (decision 6 of the Etap 4 plan). */
const SOUNDS: Readonly<Record<SfxKind, { type: OscillatorType; gain: number; notes: Note[] }>> = {
  // C6-E6-G6 rising: short and bright (~0.35 s)
  success: {
    type: 'triangle',
    gain: 0.22,
    notes: [
      { hz: 1046.5, at: 0, length: 0.14 },
      { hz: 1318.5, at: 0.08, length: 0.14 },
      { hz: 1568, at: 0.16, length: 0.2 },
    ],
  },
  // The first note of "success" alone: this tile is right, the word goes on
  placed: { type: 'triangle', gain: 0.22, notes: [{ hz: 1046.5, at: 0, length: 0.14 }] },
  // A soft low "boop" falling a fourth: never harsh, no buzzer (SPEC §4 "łagodny dźwięk")
  soft: {
    type: 'sine',
    gain: 0.18,
    notes: [
      { hz: 392, at: 0, length: 0.16 },
      { hz: 293.7, at: 0.12, length: 0.22 },
    ],
  },
};

/** Length of an effect in ms: the voice that follows starts after it. */
export function sfxDurationMs(kind: SfxKind): number {
  return Math.round(Math.max(...SOUNDS[kind].notes.map((n) => n.at + n.length)) * 1000);
}

/**
 * Plays a feedback sound next to the voice (it does not stop the player). Returns false when no
 * running AudioContext exists; the caller goes on without it.
 */
export function playSfx(kind: SfxKind, ctx: AudioContext | null = getAudioContext()): boolean {
  if (!ctx || ctx.state !== 'running') return false;
  const sound = SOUNDS[kind];
  const master = ctx.createGain();
  master.gain.value = sound.gain;
  master.connect(ctx.destination);
  for (const note of sound.notes) {
    const start = ctx.currentTime + note.at;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = sound.type;
    oscillator.frequency.value = note.hz;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(1, start + 0.015);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + note.length);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + note.length + 0.02);
  }
  return true;
}
