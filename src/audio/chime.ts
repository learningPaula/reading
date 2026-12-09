import { getAudioContext } from './audioContext';

const NOTES_HZ = [659.25, 987.77]; // E5, B5: a soft "ding-ding"

/** Short synthesized chime that confirms sound works (no audio files are needed in Etap 1). */
export function playChime(): boolean {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return false;
  const master = ctx.createGain();
  master.gain.value = 0.25;
  master.connect(ctx.destination);
  NOTES_HZ.forEach((frequency, index) => {
    const start = ctx.currentTime + index * 0.12;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(1, start + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + 0.5);
  });
  return true;
}
