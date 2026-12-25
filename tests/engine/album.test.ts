import { describe, expect, it } from 'vitest';
import { letterStickers, sessionStickers, unannounced } from '../../src/engine/album';
import type { SessionRecord } from '../../src/engine/types';
import { INDEX, item, masteredItem, progressOf, sessionRecord } from './fixtures';

const session = (id: string, change: Partial<SessionRecord> = {}) =>
  sessionRecord({
    id,
    date: id.slice(0, 10),
    kind: 'regular',
    startedAt: Date.parse(id.slice(0, 10)) + Number(id.slice(11)),
    endedAt: 1,
    endReason: 'complete',
    mastered: [],
    ...change,
  });

describe('sessionStickers', () => {
  it('one for every finished session, however many a day, also one that ran out of material', () => {
    expect(sessionStickers([])).toBe(0);
    expect(
      sessionStickers([
        session('2027-01-01#1', { endReason: 'noMaterial' }),
        session('2027-01-02#1', { endReason: 'timeLimit' }),
        session('2027-01-02#2'),
        session('2027-01-02#3', { kind: 'extra' }),
      ]),
    ).toBe(4);
  });

  it('none for a session left unfinished or replaced; they take none from the others of the day', () => {
    const left = session('2027-01-02#3', { endedAt: null });
    const replaced = session('2027-01-02#1', { endReason: 'replaced' });
    expect(sessionStickers([left])).toBe(0);
    expect(sessionStickers([replaced])).toBe(0);
    expect(sessionStickers([replaced, session('2027-01-02#2'), left])).toBe(1);
  });

  it('does not count a damaged record from a backup', () => {
    const damaged = { ...session('2027-01-01#1'), endedAt: undefined } as unknown;
    expect(sessionStickers([damaged as SessionRecord])).toBe(0);
  });
});

describe('letterStickers', () => {
  it('lists letters once earned, oldest first, even when the box dropped', () => {
    const progress = progressOf(
      masteredItem('letter:o', { masteredAt: '2027-01-03' }),
      masteredItem('letter:a', { masteredAt: '2027-01-05', box: 0 }),
      masteredItem('letter:u', { masteredAt: '2027-01-03' }),
      masteredItem('syl:ma'),
      item('letter:e'),
    );
    expect(letterStickers(INDEX, progress)).toEqual(['letter:o', 'letter:u', 'letter:a']);
  });
});

describe('unannounced', () => {
  it('letters with a sticker that no finished session named', () => {
    const progress = progressOf(
      masteredItem('letter:u', { masteredAt: '2027-01-03' }),
      masteredItem('letter:a', { masteredAt: '2027-01-01' }),
      masteredItem('letter:o', { masteredAt: '2027-01-02' }),
      masteredItem('syl:ma'),
    );
    const left = session('2027-01-03#1', { endedAt: null, mastered: ['letter:u'] });
    const finished = session('2027-01-02#1', { mastered: ['letter:o'] });
    expect(unannounced(INDEX, progress, [left, finished])).toEqual(['letter:a', 'letter:u']);
    expect(unannounced(INDEX, progressOf(), [])).toEqual([]);
  });
});
