import { describe, expect, it, vi } from 'vitest';

// Renaming the app must take one file (SPEC): pretend app.config.ts was edited.
vi.mock('../../src/config/app.config', () => ({
  appConfig: { name: 'Czytam z Puchaczem', shortName: 'Puchacz', mascot: { name: 'Puchacz' } },
}));

import { strings } from '../../src/content/strings.pl';

describe('strings.pl', () => {
  it('names the home-screen icon in the install steps after appConfig.shortName', () => {
    expect(strings.parent.installSteps[0]).toContain('uruchom ikonę „Puchacz”');
    expect(strings.parent.installSteps.join('\n')).not.toContain('Sówka');
  });
});
