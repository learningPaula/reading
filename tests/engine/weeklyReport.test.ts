import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import type { AttemptLog, ProgressMap, SessionRecord } from '../../src/engine/types';
import { firstWeek, weeklyReport, whatIsNext } from '../../src/engine/weeklyReport';
import {
  INDEX,
  M_FAMILY,
  VOWEL_IDS,
  attempt,
  ctxOf,
  item,
  masteredItem,
  passingItem,
  progressOf,
  recentOf,
  sessionRecord,
} from './fixtures';

/** Monday 11 – Sunday 17 January 2027. */
const MONDAY = '2027-01-11';
const CTX = ctxOf();

const report = (
  over: { progress?: ProgressMap; attempts?: AttemptLog[]; sessions?: SessionRecord[] } = {},
  monday = MONDAY,
) => weeklyReport(INDEX, { progress: progressOf(), attempts: [], sessions: [], ...over }, monday);
const tries = (over: Partial<AttemptLog>, pattern: string): AttemptLog[] =>
  [...pattern].map((c) =>
    attempt({
      date: MONDAY,
      ...over,
      correct: c === '1',
      chosen: c === '1' ? over.target : over.chosen,
    }),
  );

describe('weeklyReport', () => {
  it('counts the days and the finished sessions from Monday to Sunday', () => {
    const r = report({
      sessions: [
        sessionRecord({ id: 'a', date: '2027-01-10' }), // Sunday of the week before
        sessionRecord({ id: 'b', date: '2027-01-11' }),
        sessionRecord({ id: 'b2', date: '2027-01-11' }),
        sessionRecord({ id: 'c', date: '2027-01-11', kind: 'extra' }),
        sessionRecord({ id: 'd', date: '2027-01-14', endedAt: null }), // left
        sessionRecord({ id: 'd2', date: '2027-01-15', endReason: 'replaced' }),
        sessionRecord({ id: 'e', date: '2027-01-17' }),
        sessionRecord({ id: 'f', date: '2027-01-18' }),
      ],
    });
    expect(r).toMatchObject({ from: '2027-01-11', to: '2027-01-17', days: 2, sessions: 4 });
  });

  it('counts first tries without a hint; the first sounds of pictures (E0) are not reading', () => {
    const r = report({
      attempts: [
        ...tries({ target: 'letter:a', chosen: 'letter:u' }, '1110'),
        attempt({ date: MONDAY, hintUsed: true }),
        attempt({ date: MONDAY, attemptNo: 2 }),
        attempt({
          date: MONDAY,
          exercise: 'E0_FIRST_SOUND_PIC',
          target: 'phon:k',
          chosen: 'phon:k',
        }),
        attempt({ date: '2027-01-10' }),
      ],
    });
    expect(r.tries).toEqual({ count: 5, correct: 3 });
  });

  it('names what was new and what was mastered that week, in program order', () => {
    const r = report({
      progress: progressOf(
        item('syl:ma', { introducedAt: '2027-01-13' }),
        item('letter:m', { introducedAt: '2027-01-12' }),
        item('letter:i', { introducedAt: '2027-01-10' }),
        item('letter:e', { introducedAt: '2027-01-12', introducedBy: 'parent' }),
        item('word:lama', { introducedAt: '2027-01-17' }),
        item('phon:k', { introducedAt: '2027-01-12' }),
        masteredItem('letter:u', { masteredAt: '2027-01-17' }),
        masteredItem('letter:a', { masteredAt: '2027-01-11' }),
        masteredItem('letter:o', { masteredAt: '2027-01-18' }),
      ),
    });
    expect(r.introduced).toEqual({
      letters: ['M'],
      small: [],
      syllables: ['MA'],
      words: ['LAMA'],
      sentences: [],
    });
    expect(r.mastered).toEqual({
      letters: ['A', 'U'],
      small: [],
      syllables: [],
      words: [],
      sentences: [],
    });
  });

  it('names the sentences too, without a full stop; a word on a wrong picture is no mix-up', () => {
    const sentence = 'sent:kot_je_rybe' as const;
    const wrong = attempt({
      date: MONDAY,
      exercise: 'E8_READ_SENTENCE',
      target: sentence,
      chosen: 'word:koza',
      correct: false,
    });
    const r = weeklyReport(
      indexContent(curriculum),
      {
        progress: progressOf(item(sentence, { introducedAt: MONDAY })),
        attempts: [wrong, wrong, wrong],
        sessions: [],
      },
      MONDAY,
    );
    expect(r.introduced.sentences).toEqual(['KOT JE RYBĘ']);
    expect(r.confused).toEqual([]);
    expect(r.hard).toEqual([{ text: 'KOT JE RYBĘ', kind: 'sentence', count: 3, correct: 0 }]);
  });

  it('names the pairs mixed up at least twice, both directions together', () => {
    const r = report({
      attempts: [
        ...tries({ target: 'letter:a', chosen: 'letter:u' }, '00'),
        ...tries({ target: 'letter:u', chosen: 'letter:a' }, '0'),
        ...tries({ target: 'syl:ma', chosen: 'syl:mo' }, '00'),
        ...tries({ target: 'letter:i', chosen: 'letter:e' }, '0'), // once is a slip
        // E6: the slot expected MO, the child took MA; the word itself is not the mistake
        attempt({
          date: MONDAY,
          exercise: 'E6_BUILD_WORD',
          target: 'word:motyle',
          expected: 'syl:mo',
          chosen: 'syl:ma',
          correct: false,
          attemptNo: 2,
        }),
      ],
    });
    expect(r.confused).toEqual([
      { a: 'A', b: 'U', count: 3 },
      { a: 'MA', b: 'MO', count: 3 },
    ]);
  });

  it('names what was hard: at least 3 first tries, fewer than 60% right, the hardest first', () => {
    const r = report({
      attempts: [
        ...tries({ target: 'letter:a', chosen: 'letter:u' }, '101'),
        ...tries({ target: 'letter:o', chosen: 'letter:u' }, '1000'),
        ...tries({ target: 'syl:ma', chosen: 'syl:mo' }, '100'),
        ...tries({ target: 'letter:i', chosen: 'letter:u' }, '00'),
      ],
    });
    expect(r.hard).toEqual([
      { text: 'O', kind: 'letter', count: 4, correct: 1 },
      { text: 'MA', kind: 'syllable', count: 3, correct: 1 },
    ]);
  });

  it('an item that has left the program is not named', () => {
    const r = report({
      progress: progressOf(item('syl:zz', { introducedAt: MONDAY })),
      attempts: tries({ target: 'syl:zz', chosen: 'syl:ma' }, '000'),
    });
    expect(r.introduced.syllables).toEqual([]);
    expect(r.confused).toEqual([]);
    expect(r.hard).toEqual([]);
  });

  it('starts with the week of the first session', () => {
    expect(firstWeek([], '2027-01-13')).toBe('2027-01-11');
    expect(
      firstWeek(
        [sessionRecord({ date: '2027-01-12' }), sessionRecord({ date: '2026-12-27' })],
        '2027-01-13',
      ),
    ).toBe('2026-12-21');
    // a clock set back later must not hide the current week
    expect(firstWeek([sessionRecord({ date: '2027-03-01' })], '2027-01-13')).toBe('2027-01-11');
  });
});

describe('whatIsNext', () => {
  const vowels = VOWEL_IDS.map((id) => passingItem(id));

  it('names the next letter and what the program waits for before it', () => {
    expect(whatIsNext(CTX, progressOf(...vowels), MONDAY)).toEqual({
      letter: 'M',
      small: [],
      syllables: ['MA', 'MO', 'MU', 'MI', 'ME', 'MY'],
      waitsFor: [],
      words: 0,
    });
    const shaky = passingItem('letter:e', { recent: recentOf('10101') });
    const next = whatIsNext(CTX, progressOf(...vowels, shaky), MONDAY);
    expect(next).toMatchObject({ letter: 'M', waitsFor: ['E'] });
  });

  it('says how many words of the last step come before the next one', () => {
    const m = [...vowels, ...M_FAMILY.map((id) => passingItem(id)), passingItem('letter:m')];
    expect(whatIsNext(CTX, progressOf(...m), MONDAY)).toMatchObject({ letter: 'L', words: 2 });
    const one = progressOf(...m, passingItem('word:mama'));
    expect(whatIsNext(CTX, one, MONDAY)).toMatchObject({ letter: 'L', words: 1 });
  });

  it('a family that has begun goes on without waiting', () => {
    const progress = progressOf(...vowels, item('letter:m'), item('syl:ma'), item('syl:mo'));
    expect(whatIsNext(CTX, progress, MONDAY)).toEqual({
      letter: null,
      small: [],
      syllables: ['MU', 'MI', 'ME', 'MY'],
      waitsFor: [],
      words: 0,
    });
  });

  it('is empty at the end of the program', () => {
    const all = [...INDEX.content.letters, ...INDEX.content.syllables].map(({ id }) => item(id));
    expect(whatIsNext(CTX, progressOf(...all), MONDAY)).toBeNull();
  });
});
