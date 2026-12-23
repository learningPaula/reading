import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import type { AudioKey, E4Task, ItemId } from '../../src/engine/types';
import { SLIDE_MS } from '../../src/screens/session/Blend';
import { run, showTask, TASK_BASE } from './exerciseHarness';

const part = (item: ItemId, text: string) => ({ item, text, image: null, audio: null });

function blendTask(target: ItemId, parts: E4Task['parts'], demo: AudioKey[]): E4Task {
  return {
    ...TASK_BASE,
    exercise: 'E4_BLEND',
    graded: false,
    introduces: target,
    target,
    parts,
    demo,
    question: null,
    prompt: ['phr:polacz_literki'],
  };
}
const MA = blendTask(
  'syl:ma',
  [part('letter:m', 'M'), part('letter:a', 'A')],
  ['ph:m', 'ph:a', 'syl:ma'],
);
const TA = blendTask('syl:ta', [part('letter:t', 'T'), part('letter:a', 'A')], ['syl:ta']);
const KOT = blendTask(
  'syl:kot',
  [part('syl:ko', 'KO'), part('letter:t', 'T')],
  ['syl:ko', 'syl:kot'],
);

const beat = () => screen.getByTestId('blend').dataset.beat;
const start = () => fireEvent.click(screen.getByTestId('blend-arrow'));

describe('E4: the slide follows the sounds', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('M slides while "mmm" sounds, A while "aaa" sounds, then one tile MA', async () => {
    const { keys, answers, onDone } = showTask(MA, 500);
    await run(600);
    expect(beat()).toBe('parts');
    start();
    expect(beat()).toBe('first'); // at once, before the sound is loaded
    await run(100);
    expect(keys().at(-1)).toBe('ph:m');
    await run(550);
    expect([beat(), keys().at(-1)]).toEqual(['second', 'ph:a']);
    await run(620);
    expect([beat(), keys().at(-1)]).toEqual(['merged', 'syl:ma']);
    expect(screen.getByTestId('blend-merged')).toHaveTextContent('MA');
    expect(answers).toEqual([]);
    await run(1600);
    expect(answers).toMatchObject([{ answer: 'ungraded' }]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('small letters slide into a small syllable (Z5)', async () => {
    const small: E4Task = {
      ...MA,
      text: 'ma',
      parts: [part('letter:m', 'm'), part('letter:a', 'a')],
    };
    showTask(small, 500);
    await run(600);
    start();
    await run(1400);
    expect(beat()).toBe('merged');
    expect(screen.getByTestId('blend-merged')).toHaveTextContent(/^ma$/);
  });

  it('a recording shorter than the slide does not cut it', async () => {
    const { keys } = showTask(MA, 100);
    await run(600);
    start();
    await run(SLIDE_MS - 20);
    expect([beat(), keys().at(-1)]).toEqual(['first', 'ph:m']);
    await run(200);
    expect([beat(), keys().at(-1)]).toEqual(['second', 'ph:a']);
  });

  it('a stop has no sound of its own: both tiles meet in silence, then the syllable', async () => {
    const { keys } = showTask(TA, 500);
    await run(450); // the prompt still speaks: the tap cuts it
    start();
    expect(beat()).toBe('joined');
    await run(SLIDE_MS - 20);
    expect(keys()).toEqual(['phr:polacz_literki']);
    await run(40);
    expect([beat(), keys().at(-1)]).toEqual(['merged', 'syl:ta']);
  });

  it('a closed syllable that ends with a stop: KO, then T joins, then KOT', async () => {
    const { keys } = showTask(KOT, 500);
    await run(600);
    start();
    expect(beat()).toBe('first');
    await run(640);
    expect([beat(), keys().at(-1)]).toEqual(['joined', 'syl:ko']);
    await run(SLIDE_MS);
    expect([beat(), keys().at(-1)]).toEqual(['merged', 'syl:kot']);
  });

  it('with reduced motion nothing waits for a slide', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { keys } = showTask(TA, 500);
    await run(600);
    start();
    await run(10);
    expect([beat(), keys().at(-1)]).toEqual(['merged', 'syl:ta']);
  });

  it('hidden during the slide: it starts over after the pause and is not counted as done', async () => {
    const { player, provide, answers, keys } = showTask(MA, 500);
    await run(600);
    start();
    await run(200);
    player.stopAll();
    provide({ paused: true });
    await run(30_000);
    expect(answers).toEqual([]);
    provide({ paused: false, replay: 1 });
    await run(100);
    expect([beat(), keys().at(-1)]).toEqual(['parts', 'phr:polacz_literki']);
    expect(screen.getByTestId('blend-arrow')).toBeEnabled();
  });

  it('🔊 after the end does not split the joined syllable again', async () => {
    const { provide, answers } = showTask(TA, 500);
    await run(600);
    start();
    await run(SLIDE_MS + 500 + 120 + 600 + 50);
    expect(answers).toHaveLength(1);
    provide({ replay: 1 });
    expect(beat()).toBe('merged');
  });

  it('a tap left over from the previous task does not start the slide', async () => {
    showTask(MA);
    await run(100);
    start();
    expect(beat()).toBe('parts');
  });

  it('a tap on the first letter starts the same slide', async () => {
    showTask(MA);
    await run(600);
    fireEvent.click(screen.getByTestId('blend-first'));
    expect(beat()).toBe('first');
  });
});
