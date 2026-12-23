import { act, fireEvent } from '@testing-library/react';
import { fingerWay } from '../session/fingerWay';

/** Writes the letter of the E9 task on screen with one finger. The card gets a size: jsdom has none. */
export async function writeLetter(exercise: HTMLElement): Promise<void> {
  const card = exercise.querySelector('svg');
  if (card === null) throw new Error('no card');
  card.getBoundingClientRect = () => new DOMRect(0, 0, 500, 500);
  let pointerId = 100;
  for (const stroke of fingerWay(exercise.dataset.glyph ?? '')) {
    pointerId += 1;
    const [first, ...rest] = stroke.map(({ x, y }) => ({ clientX: x * 500, clientY: y * 500 }));
    fireEvent.pointerDown(exercise, { pointerId, button: 0, ...first });
    for (const point of rest) fireEvent.pointerMove(exercise, { pointerId, ...point });
    fireEvent.pointerUp(exercise, { pointerId, ...(rest.at(-1) ?? first) });
    await act(() => Promise.resolve());
  }
}
