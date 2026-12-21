import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/audio/sfx', () => ({ playSfx: vi.fn(), sfxDurationMs: () => 300 }));

import type { AudioPlayer } from '../../src/audio/player';
import { playSfx } from '../../src/audio/sfx';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import type { E2Task, TaskResult } from '../../src/engine/types';
import { ChoiceExercise } from '../../src/screens/session/ChoiceExercise';
import { SessionUiContext, type SessionUi } from '../../src/screens/session/sessionUi';
import { IDLE_MS } from '../../src/screens/session/useTaskRuntime';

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

function setup() {
  const player: AudioPlayer = {
    play: vi.fn(() => Promise.resolve('ended' as const)),
    playSequence: vi.fn(() => Promise.resolve('ended' as const)),
    stopAll: vi.fn(),
    preload: vi.fn(() => Promise.resolve()),
    forget: vi.fn(),
    setVolume: vi.fn(),
    missingKeys: () => new Set(),
    subscribeMissing: () => () => undefined,
  };
  const ui: SessionUi = {
    player,
    index: indexContent(curriculum),
    sessionId: '2026-12-21#1',
    date: '2026-12-21',
    now: () => Date.now(),
    setMood: vi.fn(),
    nextPraise: () => 'phr:brawo',
    replay: 0,
  };
  const results: TaskResult[] = [];
  render(
    <SessionUiContext.Provider value={ui}>
      <ChoiceExercise
        task={task}
        prompt={task.prompt}
        options={task.options}
        correctIndex={1}
        variant="text"
        rightKeys={['ph:m']}
        onDone={(r) => results.push(r)}
      />
    </SessionUiContext.Provider>,
  );
  return { player, results };
}

/** Lets promises and timers of the screen run. */
async function run(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

const option = (i: number) => screen.getByTestId(`option-${String(i)}`);

describe('ChoiceExercise', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(playSfx).mockClear();
  });

  it('speaks the prompt, then a right tap gives success, the sound, praise and the next task', async () => {
    const { player, results } = setup();
    await run(0);
    expect(player.playSequence).toHaveBeenCalledWith(['phr:gdzie_jest', 'ph:m']);
    fireEvent.click(option(1));
    expect(playSfx).toHaveBeenCalledWith('success');
    await run(2000);
    expect(player.playSequence).toHaveBeenLastCalledWith(['ph:m', 'phr:brawo']);
    expect(results).toHaveLength(1);
    expect(results[0]?.answer).toBe('correct');
  });

  it('a wrong tap greys the option out and repeats the prompt; two errors make the answer pulse', async () => {
    const { player, results } = setup();
    await run(0);
    fireEvent.click(option(0));
    expect(option(0)).toHaveAttribute('data-off', 'true');
    expect(option(0)).toHaveAttribute('data-shake', 'true');
    expect(playSfx).toHaveBeenCalledWith('soft');
    await run(300);
    expect(vi.mocked(player.playSequence).mock.calls.at(-1)?.[0]).toEqual([
      'phr:gdzie_jest',
      'ph:m',
    ]);
    fireEvent.click(option(2));
    expect(option(1)).toHaveAttribute('data-pulse', 'true');
    fireEvent.click(option(0));
    fireEvent.click(option(2));
    await run(2500);
    expect(results).toHaveLength(0);
    fireEvent.click(option(1));
    await run(2500);
    expect(results.map((r) => r.answer)).toEqual(['wrong']);
    expect(results[0]?.attempts).toHaveLength(2);
  });

  it('idle: the prompt is repeated every 8 s; the third time the answer is highlighted (hinted)', async () => {
    const { player, results } = setup();
    await run(0);
    const prompts = () =>
      vi.mocked(player.playSequence).mock.calls.filter((c) => c[0][0] === 'phr:gdzie_jest').length;
    expect(prompts()).toBe(1);
    await run(IDLE_MS);
    await run(IDLE_MS);
    expect(prompts()).toBe(3);
    expect(option(1)).not.toHaveAttribute('data-pulse');
    await run(IDLE_MS);
    expect(option(1)).toHaveAttribute('data-pulse', 'true');
    fireEvent.click(option(1));
    await run(2500);
    expect(results[0]?.answer).toBe('hinted');
  });

  it('a tap during the feedback skips it', async () => {
    const { player, results } = setup();
    await run(0);
    vi.mocked(player.playSequence).mockImplementation(() => new Promise(() => undefined));
    fireEvent.click(option(1));
    await run(350);
    expect(results).toHaveLength(0);
    fireEvent.pointerDown(screen.getByTestId('exercise'));
    expect(results).toHaveLength(1);
  });
});
