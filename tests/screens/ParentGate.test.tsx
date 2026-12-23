import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/app/App';
import { createRng } from '../../src/engine/rng';
import { GATE_IDLE_MS, GATE_LOCK_MS } from '../../src/screens/parent/ParentGate';
import { gateQuestion } from '../../src/screens/parent/gateQuestion';
import { gateAnswer, passGate, productOf } from '../gate.helper';

describe('gateQuestion', () => {
  it('asks for a product: six different numbers, in order, never the same twice in a row', () => {
    const rng = createRng(7);
    const random = () => rng.next();
    let previous: number | undefined;
    const places = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const q = gateQuestion(random, previous);
      expect(new Set(q.options).size).toBe(6);
      expect([...q.options].sort((a, b) => a - b)).toEqual(q.options);
      expect(q.options).toContain(q.answer);
      expect(productOf(q.text)).toBe(q.answer);
      expect(q.answer).not.toBe(previous);
      places.add(q.options.indexOf(q.answer));
      previous = q.answer;
    }
    expect(places.size).toBe(6);
  });

  it('every number on a button could be the answer: none of them can be left out unread', () => {
    const rng = createRng(3);
    const asked = new Set<number>();
    const shown = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const q = gateQuestion(() => rng.next());
      asked.add(q.answer);
      for (const n of q.options) shown.add(n);
    }
    expect([...shown].sort()).toEqual([...asked].sort());
    // above what a child can count on fingers
    expect(Math.min(...asked)).toBeGreaterThan(10);
  });
});

const hold = (ms = 3000) => {
  fireEvent.pointerDown(screen.getByTestId('parent-lock'));
  wait(ms);
};
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const touchWrong = () => {
  const answer = gateAnswer();
  const wrong = screen
    .getAllByRole('button')
    .find((b) => /^\d+$/.test(b.textContent) && b.textContent !== answer);
  if (!wrong) throw new Error('no wrong number');
  fireEvent.click(wrong);
};

describe('the parent gate in the app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(<App />);
    wait(100);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('the hold alone does not open the panel; the right number does', () => {
    hold();
    expect(screen.getByTestId('parent-gate')).toBeInTheDocument();
    expect(screen.queryByTestId('parent-screen')).toBeNull();
    passGate();
    expect(screen.getByTestId('parent-screen')).toBeInTheDocument();
  });

  it('a wrong number locks the gate for 30 s, also after leaving, then asks something else', () => {
    hold();
    const asked = gateAnswer();
    touchWrong();
    expect(screen.queryByTestId('gate-question')).toBeNull();
    expect(screen.getByTestId('gate-locked')).toHaveTextContent('30 s');
    fireEvent.click(screen.getByTestId('gate-close'));
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
    hold();
    expect(screen.getByTestId('gate-locked')).toHaveTextContent('27 s');
    wait(GATE_LOCK_MS);
    expect(gateAnswer()).toBeDefined();
    fireEvent.click(screen.getByTestId('gate-close'));
    expect(asked).toMatch(/^\d+$/);
  });

  it('the question after a wrong answer is a new one', () => {
    hold();
    const asked = gateAnswer();
    touchWrong();
    wait(GATE_LOCK_MS + 300);
    expect(gateAnswer()).not.toBe(asked);
  });

  it('returns to Start when nobody answers', () => {
    hold();
    wait(GATE_IDLE_MS - 1);
    expect(screen.getByTestId('parent-gate')).toBeInTheDocument();
    wait(1);
    expect(screen.getByTestId('start-screen')).toBeInTheDocument();
  });
});
