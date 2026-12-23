import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import type { E8Task, TaskOption, WordId } from '../../src/engine/types';
import { SENTENCE_IDLE_MS } from '../../src/screens/session/useTaskRuntime';
import { TASK_BASE, run, showTask } from './exerciseHarness';

const scene = (item: TaskOption['item'], ...words: WordId[]): TaskOption => ({
  item,
  text: null,
  image: null,
  audio: null,
  scene: words,
});

const TASK: E8Task = {
  ...TASK_BASE,
  exercise: 'E8_READ_SENTENCE',
  target: 'sent:kot_je_rybe',
  prompt: ['phr:przeczytaj_i_pokaz_obrazek'],
  display: ['Kot je rybę.'],
  words: ['Kot', 'je', 'rybę.'],
  options: [
    scene('word:koza', 'word:koza', 'word:ryba'),
    scene('sent:kot_je_rybe', 'word:kot', 'word:ryba'),
    scene('word:lody', 'word:kot', 'word:lody'),
  ],
  correctIndex: 1,
  hint: ['word:kot', 'syl:je', 'form:rybę'],
  reward: ['sent:kot_je_rybe'],
};
const PROMPT = 'phr:przeczytaj_i_pokaz_obrazek';

const option = (i: number) => screen.getByTestId(`option-${String(i)}`);
const pictures = (i: number) =>
  [...option(i).querySelectorAll('[data-testid^="picture-"]')].map((el) =>
    el.getAttribute('data-testid')?.replace('picture-word:', ''),
  );
/** The word that the hint reads now. */
const lit = () =>
  screen.getByTestId('read-sentence').querySelector('[data-now]')?.textContent ?? null;

describe('E8: read a sentence and find its picture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the sentence, two pictures on every tile, and says nothing of it', async () => {
    const { keys } = showTask(TASK);
    expect(screen.getByTestId('read-sentence')).toHaveTextContent('Kotjerybę.');
    expect([0, 1, 2].map(pictures)).toEqual([
      ['koza', 'ryba'],
      ['kot', 'ryba'],
      ['kot', 'lody'],
    ]);
    await run(5000);
    expect(keys()).toEqual([PROMPT]);
    expect(lit()).toBeNull();
  });

  it('leaves the child in peace for 20 seconds, for a sentence takes longer than a letter', async () => {
    const { keys, answers } = showTask(TASK);
    await run(200 + 19_500);
    expect(keys()).toEqual([PROMPT]);
    await run(1000);
    expect(keys()).toEqual([PROMPT, PROMPT]);
    // the right picture shows itself only after a minute (SPEC §4: the third time)
    expect(option(1)).not.toHaveAttribute('data-pulse');
    await run(2 * (SENTENCE_IDLE_MS + 200));
    expect(option(1)).toHaveAttribute('data-pulse', 'true');
    fireEvent.click(option(1));
    expect(answers[0]?.answer).toBe('hinted');
  });

  it('waits as long after the hint too', async () => {
    const { keys } = showTask(TASK);
    await run(500);
    fireEvent.click(screen.getByTestId('hint-button'));
    await run(3 * 200 + 2 * 200 + 19_500);
    expect(keys()).toEqual([PROMPT, 'word:kot', 'syl:je', 'form:rybę']);
    await run(1000);
    expect(keys().at(-1)).toBe(PROMPT);
  });

  it('the hint reads word by word and shows which word it is', async () => {
    const { keys, answers, saveHint } = showTask(TASK);
    await run(500);
    fireEvent.click(screen.getByTestId('hint-button'));
    expect(lit()).toBe('Kot');
    await run(200 + 200);
    expect(lit()).toBe('je');
    await run(200 + 200);
    expect(lit()).toBe('rybę.');
    await run(200);
    expect(lit()).toBeNull();
    expect(keys()).toEqual([PROMPT, 'word:kot', 'syl:je', 'form:rybę']);
    expect(saveHint).toHaveBeenCalledTimes(1);
    fireEvent.click(option(1));
    expect(answers[0]?.answer).toBe('hinted');
  });

  it('a second tap on the hint starts it again, and an answer stops it', async () => {
    const { keys } = showTask(TASK);
    await run(500);
    fireEvent.click(screen.getByTestId('hint-button'));
    await run(500);
    expect(lit()).toBe('je');
    fireEvent.click(screen.getByTestId('hint-button'));
    await run(100);
    expect(lit()).toBe('Kot');
    await run(350);
    expect(lit()).toBe('je');
    fireEvent.click(option(0)); // wrong
    await run(100);
    expect(lit()).toBeNull();
    await run(1500);
    expect(keys()).toEqual([PROMPT, 'word:kot', 'syl:je', 'word:kot', 'syl:je', PROMPT]);
  });

  it('the whole sentence is heard after the right answer, however long it is', async () => {
    const { keys, cut, answers, onDone } = showTask(TASK, 2600, { nextPraise: () => 'phr:brawo' });
    await run(3000);
    fireEvent.click(option(1));
    expect(answers.map((r) => r.answer)).toEqual(['correct']);
    await run(300);
    // a second tap does not cut it
    fireEvent.click(screen.getByTestId('exercise'));
    await run(2500);
    expect(onDone).not.toHaveBeenCalled();
    await run(1500);
    expect(keys().slice(0, 3)).toEqual([PROMPT, 'sent:kot_je_rybe', 'phr:brawo']);
    expect(cut).not.toContainEqual(['sent:kot_je_rybe']);
    await run(2000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a wrong picture is stored as the word that does not belong there', async () => {
    const { attempts, answers } = showTask(TASK);
    await run(500);
    fireEvent.click(option(2));
    expect(option(2)).toHaveAttribute('data-off', 'true');
    expect(attempts).toMatchObject([
      { target: 'sent:kot_je_rybe', chosen: 'word:lody', correct: false },
    ]);
    await run(1000);
    fireEvent.click(option(1));
    expect(answers[0]).toMatchObject({ answer: 'secondTry' });
  });

  it('TO JEST KOT has one picture on every tile, as big as in E7', () => {
    showTask({
      ...TASK,
      target: 'sent:to_jest_kot',
      words: ['To', 'jest', 'kot.'],
      options: [scene('sent:to_jest_kot', 'word:kot'), scene('word:koza', 'word:koza')],
      correctIndex: 0,
    });
    expect([0, 1].map(pictures)).toEqual([['kot'], ['koza']]);
    expect(option(0)).toHaveAttribute('data-variant', 'picture');
  });
});
