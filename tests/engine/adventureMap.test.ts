import { describe, expect, it } from 'vitest';
import { adventureMap } from '../../src/engine/adventureMap';
import type { ItemId } from '../../src/engine/types';
import { CONTENT, INDEX, item, masteredItem, M_FAMILY, progressOf, VOWEL_IDS } from './fixtures';

const labels = (ids: readonly ItemId[]) =>
  adventureMap(INDEX, progressOf(...ids.map((id) => item(id)))).islands.map((i) => i.label);

describe('adventureMap', () => {
  it('first day: only "?", the child stands on the first island', () => {
    const map = adventureMap(INDEX, {});
    expect(map.islands).toHaveLength(CONTENT.steps.length);
    expect(map.islands.every((i) => i.label === null && !i.won)).toBe(true);
    expect(map).toMatchObject({ here: 0, complete: false });
  });

  it('shows the letters met and stands on the last one while the next is not met', () => {
    const [a, o] = VOWEL_IDS;
    if (a === undefined || o === undefined) throw new Error('fixtures');
    const map = adventureMap(INDEX, progressOf(masteredItem(a), item(o)));
    expect(map.islands.slice(0, 3)).toMatchObject([
      { label: 'A', won: true },
      { label: 'O', won: false },
      { label: null, won: false },
    ]);
    expect(map.here).toBe(1);
  });

  it('stands on a consonant while its syllables are still coming', () => {
    const map = adventureMap(
      INDEX,
      progressOf(
        ...[...VOWEL_IDS, 'letter:m' as const, M_FAMILY[0] ?? 'syl:ma'].map((i) => item(i)),
      ),
    );
    expect(map.islands[map.here ?? -1]?.label).toBe('M');
  });

  it('a won island stays won after the letter dropped to box 0 (no punishment)', () => {
    const map = adventureMap(INDEX, progressOf(masteredItem('letter:a', { box: 0 })));
    expect(map.islands[0]?.won).toBe(true);
  });

  it('a letter the parent marked further on does not move the child there', () => {
    expect(adventureMap(INDEX, progressOf(item('letter:e'))).here).toBe(0);
  });

  it('a closed step shows a syllable the child met, never the letter-less "?" for ever', () => {
    const closed = CONTENT.steps.findIndex((s) => s.letter === null);
    const syllables = CONTENT.steps[closed]?.syllables ?? [];
    expect(labels([])[closed]).toBeNull();
    expect(labels(syllables.slice(0, 1))[closed]).toBe(
      INDEX.syllables.get(syllables[0] ?? 'syl:x')?.text,
    );
  });

  it('at the end of the adventure the last island is won and nobody stands on one (M6)', () => {
    const all = CONTENT.steps.flatMap((s) => [...(s.letter ? [s.letter] : []), ...s.syllables]);
    const map = adventureMap(INDEX, progressOf(...all.map((id) => item(id))));
    expect(map).toMatchObject({ here: null, complete: true });
    expect(map.islands.at(-1)?.won).toBe(true);
    expect(map.islands[0]?.won).toBe(false);
  });
});
