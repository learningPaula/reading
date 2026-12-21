import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { appConfig } from '../../src/config/app.config';
import { Mascot } from '../../src/ui/Mascot';

const CSS = readFileSync(join(process.cwd(), 'src/ui/Mascot.module.css'), 'utf8');

describe('Mascot', () => {
  it('is named only in the app config', () => {
    render(<Mascot mood="waving" pose="peek" />);
    const mascot = screen.getByRole('img', { name: appConfig.mascot.name });
    expect(mascot).toHaveAttribute('data-mood', 'waving');
    expect(mascot).toHaveAttribute('data-pose', 'peek');
  });

  it('every mood is a pose, not only an animation (reduced motion)', () => {
    const still = CSS.slice(0, CSS.indexOf('@media')).replace(/@keyframes[^}]*\{[^@]*?\n\}/g, '');
    for (const mood of ['happy', 'thinking', 'waving']) {
      expect(still).toMatch(
        new RegExp(`\\[data-mood='${mood}'\\] \\.armRight \\{\\s*transform: rotate`),
      );
    }
  });
});
