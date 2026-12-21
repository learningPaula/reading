import { act, fireEvent, screen, within } from '@testing-library/react';
import { strings } from '../src/content/strings.pl';

const digitsOf = (word: string): string => {
  const found = Object.entries(strings.gate.numerals).find(([, name]) => name === word);
  if (!found) throw new Error(`no numeral ${word}`);
  return found[0];
};

/** The number the gate asks for, as on its button. */
export function gateAnswer(): string {
  return digitsOf(within(screen.getByTestId('gate-question')).getByText(/^\p{Ll}+$/u).textContent);
}

/** Touches the right number; the gate is already open. */
export function passGate(): void {
  const answer = gateAnswer();
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: answer }));
  });
}
