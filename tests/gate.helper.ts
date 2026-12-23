import { act, fireEvent, screen, within } from '@testing-library/react';
import { strings } from '../src/content/strings.pl';

/** „trzy razy siedem” -> 21 */
export function productOf(question: string): number {
  const factors = Object.entries(strings.gate.factors)
    .filter(([, name]) => question.split(' ').includes(name))
    .map(([n]) => Number(n));
  const [a, b] = factors;
  if (a === undefined || b === undefined || factors.length !== 2) throw new Error(question);
  return a * b;
}

/** The number the gate asks for, as on its button. */
export function gateAnswer(): string {
  const question = within(screen.getByTestId('gate-question')).getByText(/^\p{Ll}+ razy \p{Ll}+$/u);
  return String(productOf(question.textContent));
}

/** Touches the right number; the gate is already open. */
export function passGate(): void {
  const answer = gateAnswer();
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: answer }));
  });
}
