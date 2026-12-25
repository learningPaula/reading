import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import { playSfx } from '../../src/audio/sfx';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import type { AttemptLog, E0Task, E2Task, TaskResult } from '../../src/engine/types';
import { ChoiceExercise } from '../../src/screens/session/ChoiceExercise';
import { SessionUiContext, type SessionUi } from '../../src/screens/session/sessionUi';
import { SETTLE_MS } from '../../src/platform/taps';
import { IDLE_MS } from '../../src/screens/session/useTaskRuntime';
import { createTimedPlayer } from '../session/timedPlayer';

const task: E2Task = {
  id: '2026-12-21#1#4',
  index: 4,
  exercise: 'E2_FIND_LETTER',
  target: 'letter:m',
  graded: true,
  isNew: false,
  introduces: null,
  step: null,
  scheduled: true,
  source: 'review',
  prompt: ['phr:gdzie_jest', 'ph:m'],
  requiredAudio: [],
  display: ['A', 'M', 'U'],
  options: [
    { item: 'letter:a', text: 'A', image: null, audio: null },
    { item: 'letter:m', text: 'M', image: null, audio: null },
    { item: 'letter:u', text: 'U', image: null, audio: null },
  ],
  correctIndex: 1,
};

/** E0: the options are buttons with sounds, read one by one after the prompt. */
const soundTask = {
  ...task,
  exercise: 'E0_FIRST_SOUND_PIC',
  target: 'phon:k',
  cueWord: 'word:kot',
  image: '1F431',
  prompt: ['phr:posluchaj'],
  display: [],
  options: [
    { item: 'phon:m', text: null, image: null, audio: 'ph:m' },
    { item: 'phon:k', text: null, image: null, audio: 'ph:k' },
  ],
} as unknown as E0Task;

interface Setup {
  task?: E2Task | E0Task;
  msPerKey?: number;
  prior?: readonly AttemptLog[];
  hint?: boolean;
}

function setup({ task: shown = task, msPerKey = 200, prior = [], hint = false }: Setup = {}) {
  const timed = createTimedPlayer(msPerKey);
  const answers: TaskResult[] = [];
  const attempts: AttemptLog[] = [];
  const onDone = vi.fn();
  const base: SessionUi = {
    player: timed.player,
    index: indexContent(curriculum),
    sessionId: '2026-12-21#1',
    date: '2026-12-21',
    now: () => Date.now(),
    setMood: vi.fn(),
    nextPraise: () => 'phr:brawo',
    replay: 0,
    paused: false,
    priorAttempts: prior,
    priorHint: false,
    saveAttempt: (a) => attempts.push(a),
    saveHint: vi.fn(),
    rest: vi.fn(),
    saveAnswer: (r) => answers.push(r),
  };
  const screenOf = (ui: SessionUi) => (
    <SessionUiContext.Provider value={ui}>
      <ChoiceExercise
        task={shown}
        prompt={shown.prompt}
        options={shown.options}
        correctIndex={1}
        variant={shown.exercise === 'E0_FIRST_SOUND_PIC' ? 'sound' : 'text'}
        hint={hint ? ['syl:ma'] : undefined}
        rightKeys={shown.exercise === 'E0_FIRST_SOUND_PIC' ? ['ph:k'] : ['ph:m']}
        onDone={onDone}
      />
    </SessionUiContext.Provider>
  );
  const view = render(screenOf(base));
  let ui = base;
  return {
    ...timed,
    answers,
    attempts,
    onDone,
    /** Changes what SessionScreen provides, e.g. a pause or a replay request. */
    provide(change: Partial<SessionUi>) {
      ui = { ...ui, ...change };
      act(() => view.rerender(screenOf(ui)));
    },
  };
}

/** Lets promises and timers of the screen run. */
async function run(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

const option = (i: number) => screen.getByTestId(`option-${String(i)}`);
const PROMPT = 'phr:gdzie_jest ph:m';

describe('ChoiceExercise', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.mocked(playSfx).mockClear();
  });

  it('speaks the prompt, then a right tap gives success, the sound, praise and the next task', async () => {
    const { keys, answers, onDone } = setup();
    await run(500);
    expect(keys()).toEqual([PROMPT]);
    fireEvent.click(option(1));
    expect(playSfx).toHaveBeenCalledWith('success');
    // stored at the tap, not after the feedback: leaving the screen now loses nothing
    expect(answers.map((r) => r.answer)).toEqual(['correct']);
    expect(onDone).not.toHaveBeenCalled();
    await run(2500);
    expect(keys()).toEqual([PROMPT, 'ph:m', 'phr:brawo']);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(answers).toHaveLength(1);
  });

  it('a long recording is followed by the next task, not by cut praise', async () => {
    const { keys, cut, onDone } = setup({ msPerKey: 1600 });
    await run(3300);
    fireEvent.click(option(1));
    await run(2200);
    expect(keys()).toEqual([PROMPT, 'ph:m']);
    expect(cut).toEqual([]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a wrong tap greys the option out and repeats the prompt; two errors make the answer pulse', async () => {
    const { keys, answers, attempts, onDone } = setup();
    await run(500);
    fireEvent.click(option(0));
    expect(option(0)).toHaveAttribute('data-off', 'true');
    expect(option(0)).toHaveAttribute('data-shake', 'true');
    expect(playSfx).toHaveBeenCalledWith('soft');
    expect(attempts).toMatchObject([{ attemptNo: 1, chosen: 'letter:a', correct: false }]);
    await run(300);
    expect(keys()).toEqual([PROMPT, PROMPT]);
    fireEvent.click(option(2));
    expect(option(1)).toHaveAttribute('data-pulse', 'true');
    fireEvent.click(option(0));
    fireEvent.click(option(2));
    await run(2500);
    expect(answers).toHaveLength(0);
    fireEvent.click(option(1));
    await run(2500);
    expect(answers.map((r) => r.answer)).toEqual(['wrong']);
    expect(answers[0]?.attempts).toHaveLength(2);
    expect(attempts).toHaveLength(2);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('idle: the prompt is repeated every 8 s; the third time the answer is highlighted (hinted)', async () => {
    const { keys, answers } = setup();
    await run(450);
    expect(keys()).toHaveLength(1);
    await run(IDLE_MS + 450);
    await run(IDLE_MS + 450);
    expect(keys()).toEqual([PROMPT, PROMPT, PROMPT]);
    expect(option(1)).not.toHaveAttribute('data-pulse');
    await run(IDLE_MS + 450);
    expect(option(1)).toHaveAttribute('data-pulse', 'true');
    fireEvent.click(option(1));
    expect(answers[0]?.answer).toBe('hinted');
    // from the end of the first prompt (400 ms), not of its last repeat
    expect(answers[0]?.attempts[0]?.responseMs).toBeGreaterThan(3 * IDLE_MS);
  });

  it('the hint button reads the parts but does not show the answer', async () => {
    const { keys, answers } = setup({ hint: true });
    await run(500);
    fireEvent.click(screen.getByTestId('hint-button'));
    await run(300);
    expect(keys().at(-1)).toBe('syl:ma');
    expect(option(1)).not.toHaveAttribute('data-pulse');
    fireEvent.click(option(1));
    expect(answers[0]?.answer).toBe('hinted');
  });

  it('a tap during the feedback skips it with its click, never with the press', async () => {
    const { onDone } = setup();
    await run(500);
    fireEvent.click(option(1));
    await run(450); // the letter was heard; the praise comes
    // the press must not end the task: its click would land on the next task's option
    fireEvent.pointerDown(screen.getByTestId('exercise'));
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('exercise'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a double tap does not cut the sound of the right answer', async () => {
    const { onDone, keys, cut } = setup();
    await run(500);
    fireEvent.click(option(1));
    await run(150);
    fireEvent.click(option(1)); // before the sound
    await run(150);
    fireEvent.click(screen.getByTestId('exercise')); // during it
    await run(5000);
    expect(keys()).toEqual([PROMPT, 'ph:m', 'phr:brawo']);
    expect(cut).toEqual([]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a tap right after the task appeared belongs to the previous one', async () => {
    const { answers, attempts } = setup();
    await run(SETTLE_MS - 1);
    fireEvent.click(option(0));
    expect(option(0)).not.toHaveAttribute('data-off');
    await run(1);
    fireEvent.click(option(1));
    expect(answers.map((r) => r.answer)).toEqual(['correct']);
    expect(attempts).toEqual([]);
  });

  it('🔊 during the feedback changes nothing', async () => {
    const { keys, provide, cut } = setup();
    await run(500);
    fireEvent.click(option(1));
    await run(300);
    provide({ replay: 1 });
    await run(300);
    expect(keys()).toEqual([PROMPT, 'ph:m', 'phr:brawo']);
    expect(cut).toEqual([]);
  });

  it('paused (app hidden): no sound, no idle repeats, no hint; the prompt once after the pause', async () => {
    const { player, keys, provide, answers } = setup();
    await run(100);
    player.stopAll();
    provide({ paused: true });
    await run(60_000);
    expect(keys()).toEqual([PROMPT]);
    expect(option(1)).not.toHaveAttribute('data-pulse');
    provide({ paused: false, replay: 1 });
    await run(500);
    expect(keys()).toEqual([PROMPT, PROMPT]);
    fireEvent.click(option(1));
    expect(answers[0]?.answer).toBe('correct');
    // the minute in the background is not thinking time
    expect(answers[0]?.attempts[0]?.responseMs).toBeLessThan(1000);
  });

  it('paused while idle: the timer stops too', async () => {
    const { keys, provide } = setup();
    await run(5000);
    provide({ paused: true });
    await run(60_000);
    expect(keys()).toEqual([PROMPT]);
  });

  it('errors made before an interruption stay made', async () => {
    const wrong = (attemptNo: 1 | 2, chosen: AttemptLog['chosen']) =>
      ({ attemptNo, chosen, correct: false, hintUsed: false }) as AttemptLog;
    const { answers } = setup({ prior: [wrong(1, 'letter:a'), wrong(2, 'letter:u')] });
    await run(500);
    expect(option(0)).toHaveAttribute('data-off', 'true');
    expect(option(2)).toHaveAttribute('data-off', 'true');
    expect(option(1)).toHaveAttribute('data-pulse', 'true');
    fireEvent.click(option(1));
    expect(answers[0]).toMatchObject({ answer: 'wrong' });
    expect(answers[0]?.attempts).toHaveLength(2);
  });

  describe('E0: the options are read one by one', () => {
    it('counts taps only after every option was heard', async () => {
      const { keys, answers } = setup({ task: soundTask });
      await run(500);
      fireEvent.click(option(1));
      expect(answers).toHaveLength(0);
      await run(1000);
      expect(keys()).toEqual(['phr:posluchaj', 'ph:m', 'ph:k']);
      fireEvent.click(option(1));
      expect(answers).toHaveLength(1);
    });

    it('a right answer in a gap of a repeated round stops the reading', async () => {
      const { keys, provide, cut } = setup({ task: soundTask });
      await run(2000);
      provide({ replay: 1 });
      await run(500); // prompt, first option, now in the gap
      fireEvent.click(option(1));
      await run(2500);
      expect(keys().slice(3)).toEqual(['phr:posluchaj', 'ph:m', 'ph:k', 'phr:brawo']);
      expect(cut).toEqual([]);
    });

    it('🔊 in a gap starts one new round; the old one does not cut it', async () => {
      const { keys, provide, cut } = setup({ task: soundTask });
      await run(500);
      provide({ replay: 1 });
      await run(1500);
      expect(keys()).toEqual(['phr:posluchaj', 'ph:m', 'phr:posluchaj', 'ph:m', 'ph:k']);
      expect(cut).toEqual([]);
    });
  });
});
