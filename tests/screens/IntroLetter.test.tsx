import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import type { E1Task } from '../../src/engine/types';
import { IDLE_MS } from '../../src/screens/session/useTaskRuntime';
import { run, showTask, TASK_BASE } from './exerciseHarness';

const M: E1Task = {
  ...TASK_BASE,
  exercise: 'E1_INTRO_LETTER',
  target: 'letter:m',
  graded: false,
  letter: 'letter:m',
  glyph: 'M',
  cueWord: null,
  image: null,
  touches: 3,
  prompt: ['phr:to_jest_literka', 'ph:m'],
};
const letter = () => screen.getByTestId('intro-letter');

describe('E1: a new letter', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('pulses („touch me”) until all three touches are done', async () => {
    const { answers } = showTask(M);
    await run(700);
    expect(letter()).toHaveAttribute('data-pulse');
    fireEvent.click(letter());
    await run(IDLE_MS * 2); // the child waits: the letter still asks
    expect(letter()).toHaveAttribute('data-pulse');
    fireEvent.click(letter());
    await run(500);
    expect(letter()).toHaveAttribute('data-pulse');
    fireEvent.click(letter());
    expect(letter()).not.toHaveAttribute('data-pulse');
    expect(answers).toMatchObject([{ answer: 'ungraded' }]);
  });

  it('every touch plays the sound; impatient taps do not cut the last one', async () => {
    const { keys, cut, onDone } = showTask(M, 600);
    await run(1500);
    for (let i = 0; i < 5; i++) {
      fireEvent.click(letter());
      await run(200);
    }
    await run(3000);
    expect(keys().slice(1)).toEqual(['ph:m', 'ph:m', 'ph:m']);
    expect(cut.at(-1)).toEqual(['ph:m']);
    expect(cut).toHaveLength(2); // the first two; the third was heard to its end
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a small letter comes next to its capital, which the child knows', async () => {
    const { keys } = showTask({
      ...M,
      target: 'small:m',
      small: 'm',
      prompt: ['phr:to_jest_mala_literka', 'ph:m'],
    });
    await run(700);
    expect(letter()).toHaveTextContent('Mm');
    expect(letter()).toHaveAccessibleName('m');
    expect(screen.getByText('M')).toHaveAttribute('data-known');
    expect(screen.getByTestId('intro-small')).not.toHaveAttribute('data-known');
    fireEvent.click(letter());
    await run(300);
    expect(keys()).toEqual(['phr:to_jest_mala_literka ph:m', 'ph:m']);
  });

  it('Ł comes with its small ł at once: neither is known', async () => {
    showTask({ ...M, target: 'letter:ł', letter: 'letter:ł', glyph: 'Ł', small: 'ł' });
    await run(700);
    expect(letter()).toHaveTextContent('Łł');
    expect(screen.getByText('Ł')).not.toHaveAttribute('data-known');
  });
});
