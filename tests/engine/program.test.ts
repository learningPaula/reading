// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  availableWords,
  countBrakeItems,
  decideNewMaterial,
  evaluateGate,
  introducedGlyphs,
  missingAudioForNextSteps,
  programStatus,
  waitsForRecordings,
  wordsToMeet,
} from '../../src/engine/program';
import type { CheckpointInput, ItemId, ItemProgress, ProgressMap } from '../../src/engine/types';
import { SOFT_I } from '../../src/content/graphemes';
import { indexContent } from '../../src/content/index';
import {
  CONTENT,
  INDEX,
  LATER_CONTENT,
  LATER_INDEX,
  L_FAMILY,
  M_FAMILY,
  PARAMS,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  YESTERDAY,
  allAudio,
  audioWithout,
  deepFreeze,
  item,
  masteredItem,
  passingItem,
  progressOf,
  recentOf,
  recordedOnlyPhonemes,
  sessionRecord,
} from './fixtures';

const vowelsPassing: readonly ItemProgress[] = VOWEL_IDS.map((id) => passingItem(id));
const withM = (...extra: ItemProgress[]): ProgressMap =>
  progressOf(...vowelsPassing, passingItem('letter:m'), ...extra);

function input(overrides: Partial<CheckpointInput> = {}): CheckpointInput {
  return deepFreeze({
    index: INDEX,
    params: PARAMS,
    audio: allAudio,
    kind: 'regular',
    length: 'normal',
    today: TODAY,
    progress: progressOf(...vowelsPassing),
    todaySessions: [],
    answers: 5,
    correct: 5,
    slotsLeft: 15,
    atTaskIndex: 5,
    ...overrides,
  });
}

/** Every letter and syllable introduced and passing (the end of the fixture program). */
const everything = progressOf(
  ...CONTENT.letters.map((l) => passingItem(l.id)),
  ...CONTENT.syllables.map((s) => passingItem(s.id)),
);

describe('programStatus (§6.1)', () => {
  it('starts with step A before anything is introduced', () => {
    const status = programStatus(INDEX, {});
    expect(status.nextStep?.step.id).toBe('step:a');
    expect(status.continuation).toBe(false);
    expect(status.currentLevel).toBeNull();
    expect(status.adventureComplete).toBe(false);
  });

  it('completes a vowel step with its letter', () => {
    const status = programStatus(INDEX, progressOf(item('letter:a')));
    expect(status.steps[0]).toMatchObject({ complete: true, started: true });
    expect(status.nextStep?.step.id).toBe('step:o');
    expect(status.currentLevel).toBe('1');
  });

  it('does not start a consonant step with its letter alone (parent-known M)', () => {
    const status = programStatus(INDEX, withM());
    expect(status.nextStep?.step.id).toBe('step:m');
    expect(status.nextStep?.started).toBe(false);
    expect(status.continuation).toBe(false);
    expect(status.currentLevel).toBe('1');
  });

  it('continues a consonant step once one family syllable is introduced', () => {
    const status = programStatus(INDEX, withM(item('syl:ma')));
    expect(status.nextStep?.step.id).toBe('step:m');
    expect(status.nextStep?.introduced).toEqual(['syl:ma']);
    expect(status.continuation).toBe(true);
    expect(status.currentLevel).toBe('2');
  });

  it('reports the end of the adventure (M6)', () => {
    const status = programStatus(INDEX, everything);
    expect(status.nextStep).toBeNull();
    expect(status.adventureComplete).toBe(true);
    expect(status.currentLevel).toBe('5');
  });
});

describe('evaluateGate (D5)', () => {
  const level1 = (...items: ItemProgress[]) =>
    evaluateGate(INDEX, progressOf(...items), '1', PARAMS);
  const passing = [passingItem('letter:a'), passingItem('letter:o')];

  it('passes as bootstrap while fewer than 3 letters are introduced or before any step', () => {
    expect(level1(item('letter:a'), item('letter:o'))).toMatchObject({
      passed: true,
      bootstrap: true,
    });
    expect(evaluateGate(INDEX, {}, null, PARAMS).bootstrap).toBe(true);
  });

  it('passes with 5 first attempts, 4 correct, on 2 days', () => {
    const report = level1(...passing, passingItem('letter:u'));
    expect(report.passed).toBe(true);
    expect(report.items).toHaveLength(3);
    expect(report.items[2]).toEqual({
      id: 'letter:u',
      firstAttempts: 5,
      accuracy: 0.8,
      correctDays: 2,
      pass: true,
    });
  });

  it('fails with only 4 first attempts', () => {
    expect(level1(...passing, passingItem('letter:u', { recent: recentOf('1111') })).passed).toBe(
      false,
    );
  });

  it('fails with 3 of 5 correct', () => {
    expect(level1(...passing, passingItem('letter:u', { recent: recentOf('11010') })).passed).toBe(
      false,
    );
  });

  it('fails with 5 of 5 correct on a single day', () => {
    const oneDay = passingItem('letter:u', { recent: recentOf('11111'), correctDays: [YESTERDAY] });
    expect(level1(...passing, oneDay).passed).toBe(false);
  });

  it('exempts a parent-known letter until it has 5 graded answers', () => {
    const known = item('letter:u', { introducedBy: 'parent', box: 3, gradedCount: 0 });
    expect(level1(...passing, known).passed).toBe(true);
    const failing = { ...known, gradedCount: 5, recent: recentOf('00000') };
    expect(level1(...passing, failing).passed).toBe(false);
  });

  it('ignores other levels, words and phonemes', () => {
    const report = level1(
      ...passing,
      passingItem('letter:u'),
      item('syl:ma'),
      item('word:mama'),
      item('phon:k'),
    );
    expect(report.items.map((i) => i.id)).toEqual(['letter:a', 'letter:o', 'letter:u']);
    expect(report.passed).toBe(true);
  });
});

describe('countBrakeItems (D5)', () => {
  it('counts only graded box-0 letters and syllables', () => {
    const graded = (id: ItemProgress['id']) => item(id, { box: 0, gradedCount: 1 });
    expect(countBrakeItems(progressOf(item('syl:ma', { gradedCount: 0 })), PARAMS)).toBe(0);
    expect(countBrakeItems(progressOf(graded('word:mama'), graded('phon:k')), PARAMS)).toBe(0);
    expect(
      countBrakeItems(
        progressOf(
          graded('letter:m'),
          graded('syl:ma'),
          graded('syl:mo'),
          item('letter:a', { box: 1, gradedCount: 3 }),
        ),
        PARAMS,
      ),
    ).toBe(3);
  });
});

describe('decideNewMaterial (§6.5)', () => {
  it('starts step M with the letter and 3 syllables in a normal session', () => {
    const result = decideNewMaterial(input());
    expect(result.decision).toEqual({
      kind: 'newStep',
      step: 'step:m',
      items: ['letter:m', 'syl:ma', 'syl:mo', 'syl:mu'],
    });
    expect(result).toMatchObject({
      atTaskIndex: 5,
      answers: 5,
      correct: 5,
      weakDay: false,
      box0Items: 0,
    });
    expect(result.gate.passed).toBe(true);
  });

  it('takes the letter and 2 syllables in a short session', () => {
    expect(decideNewMaterial(input({ length: 'short' })).decision).toEqual({
      kind: 'newStep',
      step: 'step:m',
      items: ['letter:m', 'syl:ma', 'syl:mo'],
    });
  });

  it('starts a vowel step with its letter only', () => {
    expect(decideNewMaterial(input({ progress: {} })).decision).toEqual({
      kind: 'newStep',
      step: 'step:a',
      items: ['letter:a'],
    });
  });

  it('refuses an extra session first, even when other refusals apply', () => {
    const braked = withM(
      item('syl:ma', { gradedCount: 1 }),
      item('syl:mo', { gradedCount: 1 }),
      item('syl:mu', { gradedCount: 1 }),
    );
    expect(decideNewMaterial(input({ kind: 'extra', progress: braked })).decision).toEqual({
      kind: 'none',
      reason: 'extraSession',
    });
  });

  describe('when a session earlier today had new material', () => {
    const today = [
      sessionRecord({ newStep: 'step:u' }),
      sessionRecord({ continuedStep: 'step:m', endedAt: null }),
    ];
    const refused = { kind: 'none', reason: 'alreadyToday' };

    it('refuses a new step, whether that one was new or continued', () => {
      for (const session of today) {
        expect(decideNewMaterial(input({ todaySessions: [session] })).decision).toEqual(refused);
      }
    });

    it('goes on with a started family', () => {
      const progress = withM(item('syl:ma'), item('syl:mo'), item('syl:mu'));
      expect(decideNewMaterial(input({ progress, todaySessions: today })).decision).toEqual({
        kind: 'continueStep',
        step: 'step:m',
        items: ['syl:mi', 'syl:me', 'syl:my'],
      });
    });

    it('brings the first three letters: with one or two there is hardly anything to practise', () => {
      const met = (...ids: ItemId[]) => progressOf(...ids.map((id) => item(id)));
      const after = (...ids: ItemId[]) =>
        decideNewMaterial(input({ progress: met(...ids), todaySessions: today })).decision;
      expect(after('letter:a')).toMatchObject({ kind: 'newStep', step: 'step:o' });
      expect(after('letter:a', 'letter:o')).toMatchObject({ kind: 'newStep', step: 'step:u' });
      expect(after('letter:a', 'letter:o', 'letter:u')).toEqual(refused);
    });
  });

  it('refuses at the end of the adventure (M6)', () => {
    expect(decideNewMaterial(input({ progress: everything })).decision).toEqual({
      kind: 'none',
      reason: 'adventureComplete',
    });
  });

  it('brakes with more than 2 graded items in box 0', () => {
    const graded = (id: ItemProgress['id']) => passingItem(id, { box: 0 });
    const progress = progressOf(
      ...vowelsPassing.slice(0, 3),
      graded('letter:i'),
      graded('letter:e'),
      graded('letter:y'),
    );
    const result = decideNewMaterial(input({ progress }));
    expect(result.decision).toEqual({ kind: 'none', reason: 'brake' });
    expect(result.box0Items).toBe(3);
    const two = progressOf(...vowelsPassing.slice(0, 4), graded('letter:e'), graded('letter:y'));
    expect(decideNewMaterial(input({ progress: two })).decision.kind).toBe('newStep');
  });

  it('refuses on a weak day: at least 5 answers and under 60% correct (G6)', () => {
    const weak = decideNewMaterial(input({ answers: 5, correct: 2 }));
    expect(weak.decision).toEqual({ kind: 'none', reason: 'weakDay' });
    expect(weak.weakDay).toBe(true);
    expect(decideNewMaterial(input({ answers: 4, correct: 0 })).decision.kind).toBe('newStep');
    expect(decideNewMaterial(input({ answers: 5, correct: 3 })).decision.kind).toBe('newStep');
  });

  it('refuses a new step while the gate is closed', () => {
    const progress = progressOf(
      ...vowelsPassing.slice(0, 5),
      passingItem('letter:y', { recent: recentOf('1100') }),
    );
    const result = decideNewMaterial(input({ progress }));
    expect(result.decision).toEqual({ kind: 'none', reason: 'gate' });
    expect(result.gate.items.find((i) => !i.pass)?.id).toBe('letter:y');
  });

  describe('waits for words of the step before (unlock.wordsOfLastStep)', () => {
    // M is done; EMU and MAMA are its words, L comes next
    const passing = (id: ItemProgress['id']) => passingItem(id);
    const afterM = (...more: ItemProgress[]) => withM(...M_FAMILY.map(passing), ...more);
    const decide = (over: Partial<CheckpointInput>) => decideNewMaterial(input(over)).decision;

    it('refuses a new step until the child has met them all, when there are few', () => {
      expect(decide({ progress: afterM() })).toEqual({ kind: 'none', reason: 'words' });
      const one = afterM(passing('word:mama'));
      expect(decide({ progress: one })).toEqual({ kind: 'none', reason: 'words' });
      const both = afterM(passing('word:mama'), item('word:emu', { introducedAt: TODAY }));
      expect(decide({ progress: both })).toMatchObject({ kind: 'newStep', step: 'step:l' });
    });

    it('waits for no more than the number in the parameters', () => {
      const params = { ...PARAMS, unlock: { ...PARAMS.unlock, wordsOfLastStep: 1 } };
      const one = afterM(passing('word:mama'));
      expect(decide({ progress: one, params })).toMatchObject({ kind: 'newStep' });
      const none = { ...PARAMS, unlock: { ...PARAMS.unlock, wordsOfLastStep: 0 } };
      expect(decide({ progress: afterM(), params: none })).toMatchObject({ kind: 'newStep' });
    });

    it('never waits for a word that cannot come: without a sound, or too long for E6', () => {
      const one = afterM(passing('word:mama'));
      expect(decide({ progress: one, audio: audioWithout('word:emu') })).toMatchObject({
        kind: 'newStep',
      });
      const params = { ...PARAMS, words: { ...PARAMS.words, e6MaxTiles: 1 } };
      expect(decide({ progress: afterM(), params })).toMatchObject({ kind: 'newStep' });
    });
  });

  it('continues a started family without the gate (3 / 2 syllables)', () => {
    const failing = progressOf(
      ...vowelsPassing,
      item('letter:m'),
      item('syl:ma'),
      item('syl:mo'),
      item('syl:mu'),
    );
    expect(decideNewMaterial(input({ progress: failing })).decision).toEqual({
      kind: 'continueStep',
      step: 'step:m',
      items: ['syl:mi', 'syl:me', 'syl:my'],
    });
    expect(decideNewMaterial(input({ progress: failing, length: 'short' })).decision).toEqual({
      kind: 'continueStep',
      step: 'step:m',
      items: ['syl:mi', 'syl:me'],
    });
  });

  it('introduces 2 closed syllables per session', () => {
    const progress = progressOf(
      ...CONTENT.letters.filter((l) => l.id !== 'letter:c').map((l) => passingItem(l.id)),
      ...CONTENT.syllables
        .filter((s) => s.step !== 'step:closed-1' && s.step !== 'step:c')
        .map((s) => passingItem(s.id)),
    );
    expect(decideNewMaterial(input({ progress })).decision).toEqual({
      kind: 'newStep',
      step: 'step:closed-1',
      items: ['syl:lot', 'syl:tam'],
    });
    const one = {
      ...PARAMS,
      pacing: { ...PARAMS.pacing, letterlessPerSession: { short: 1, normal: 1 } },
    };
    expect(decideNewMaterial(input({ progress, params: one })).decision).toEqual({
      kind: 'newStep',
      step: 'step:closed-1',
      items: ['syl:lot'],
    });
  });

  it('starts a parent-known consonant with its syllables only (Z4)', () => {
    const known = item('letter:m', { introducedBy: 'parent', box: 3 });
    expect(
      decideNewMaterial(input({ progress: progressOf(...vowelsPassing, known) })).decision,
    ).toEqual({
      kind: 'newStep',
      step: 'step:m',
      items: ['syl:ma', 'syl:mo', 'syl:mu'],
    });
  });

  it('stops the family at the first syllable whose E4 cannot be played', () => {
    expect(decideNewMaterial(input({ audio: audioWithout('syl:mu') })).decision).toEqual({
      kind: 'newStep',
      step: 'step:m',
      items: ['letter:m', 'syl:ma', 'syl:mo'],
    });
  });

  it('never starts a consonant step on its letter alone (missingAudio)', () => {
    expect(decideNewMaterial(input({ audio: audioWithout('syl:ma') })).decision).toEqual({
      kind: 'none',
      reason: 'missingAudio',
    });
    expect(decideNewMaterial(input({ audio: recordedOnlyPhonemes })).decision).toEqual({
      kind: 'none',
      reason: 'missingAudio',
    });
  });

  it('refuses a letter without its recorded phoneme', () => {
    expect(decideNewMaterial(input({ audio: audioWithout('ph:m') })).decision).toEqual({
      kind: 'none',
      reason: 'missingAudio',
    });
    const first = input({ progress: {}, answers: 0, correct: 0, audio: audioWithout('ph:a') });
    expect(decideNewMaterial(first).decision).toEqual({ kind: 'none', reason: 'missingAudio' });
  });

  it('refuses with fewer than 3 task slots left', () => {
    expect(decideNewMaterial(input({ slotsLeft: 2 })).decision).toEqual({
      kind: 'none',
      reason: 'noRoom',
    });
    expect(decideNewMaterial(input({ slotsLeft: 3 })).decision.kind).toBe('newStep');
  });
});

describe('introducedGlyphs and availableWords (G7)', () => {
  const mFamilyOn = (date: string): ItemProgress[] => [
    ...vowelsPassing,
    passingItem('letter:m'),
    ...M_FAMILY.map((id) => passingItem(id, { introducedAt: date })),
  ];

  it('lists the glyphs of introduced letters', () => {
    expect([...introducedGlyphs(INDEX, withM())].sort()).toEqual([
      'A',
      'E',
      'I',
      'M',
      'O',
      'U',
      'Y',
    ]);
  });

  it('makes MAMA available the day after MA was introduced', () => {
    const progress = progressOf(...mFamilyOn(TODAY));
    expect(availableWords(INDEX, progress, TODAY, PARAMS)).toEqual([]);
    expect(availableWords(INDEX, progress, TOMORROW, PARAMS)).toEqual(['word:mama', 'word:emu']);
  });

  it('makes a word available on the same day with delayDays 0 (literal G7)', () => {
    const params = { ...PARAMS, words: { ...PARAMS.words, delayDays: 0 } };
    expect(availableWords(INDEX, progressOf(...mFamilyOn(TODAY)), TODAY, params)).toContain(
      'word:mama',
    );
  });

  it('needs every letter and part: no LAMA without L and LA', () => {
    const mOnly = progressOf(...mFamilyOn(YESTERDAY));
    expect(availableWords(INDEX, mOnly, TODAY, PARAMS)).not.toContain('word:lama');
    expect(availableWords(INDEX, mOnly, TODAY, PARAMS)).not.toContain('word:mata');
    const withL = progressOf(
      ...mFamilyOn(YESTERDAY),
      passingItem('letter:l'),
      passingItem('syl:la'),
    );
    const words = availableWords(INDEX, withL, TODAY, PARAMS);
    expect(words).toContain('word:lama');
    expect(words).toContain('word:lamy');
  });

  it('needs the letter of every grapheme, not only the parts: no EMU without M', () => {
    const mu = passingItem('syl:mu', { introducedAt: YESTERDAY });
    expect(availableWords(INDEX, progressOf(...vowelsPassing, mu), TODAY, PARAMS)).not.toContain(
      'word:emu',
    );
    const withLetterM = progressOf(...vowelsPassing, passingItem('letter:m'), mu);
    expect(availableWords(INDEX, withLetterM, TODAY, PARAMS)).toContain('word:emu');
  });

  it('never returns cue words, even when all their letters are introduced', () => {
    const words = availableWords(INDEX, everything, TOMORROW, PARAMS);
    expect(words).not.toContain('word:auto');
    expect(words).not.toContain('word:tort');
    expect(words).toContain('word:lot');
  });
});

describe('missingAudioForNextSteps (G9 parent panel)', () => {
  it('lists the unrecorded syllables of the next two steps (scenario g)', () => {
    const missing = missingAudioForNextSteps(
      INDEX,
      progressOf(...vowelsPassing),
      recordedOnlyPhonemes,
      PARAMS,
      true,
      2,
    );
    expect(missing.map((n) => n.key)).toEqual([...M_FAMILY, ...L_FAMILY]);
    expect(missing.every((n) => n.recordedOnly)).toBe(true);
  });

  it('lists E0 phonemes and cue words first while the side path is not done', () => {
    const missing = missingAudioForNextSteps(
      INDEX,
      progressOf(...vowelsPassing),
      audioWithout('ph:k', 'word:kot', 'syl:mo'),
      PARAMS,
      false,
      1,
    );
    expect(missing).toEqual([
      { key: 'ph:k', recordedOnly: true },
      { key: 'word:kot', recordedOnly: false },
      { key: 'syl:mo', recordedOnly: true },
    ]);
  });

  it('is empty when everything can be played', () => {
    expect(missingAudioForNextSteps(INDEX, {}, allAudio, PARAMS, false, 2)).toEqual([]);
  });

  it('includes the letter needs of a step whose letter is not introduced', () => {
    const missing = missingAudioForNextSteps(
      INDEX,
      progressOf(...vowelsPassing),
      audioWithout('ph:m'),
      PARAMS,
      true,
      1,
    );
    expect(missing).toEqual([{ key: 'ph:m', recordedOnly: true }]);
  });

  it('skips introduced items', () => {
    const progress = progressOf(...vowelsPassing, masteredItem('letter:m'), item('syl:ma'));
    const missing = missingAudioForNextSteps(
      INDEX,
      progress,
      recordedOnlyPhonemes,
      PARAMS,
      true,
      1,
    );
    expect(missing.map((n) => n.key)).toEqual(M_FAMILY.slice(1));
  });
});

describe('waitsForRecordings (G9: the parent hears of it before the next session)', () => {
  const waits = (progress: ProgressMap, audio = allAudio) =>
    waitsForRecordings(INDEX, progress, audio, PARAMS);

  it('is true while the next letter or the first syllable of its family cannot be played', () => {
    expect(waits({}, audioWithout('ph:a'))).toBe(true);
    expect(waits(progressOf(...vowelsPassing), audioWithout('ph:m'))).toBe(true);
    expect(waits(progressOf(...vowelsPassing), audioWithout('syl:ma'))).toBe(true);
    expect(waits(progressOf(...vowelsPassing), recordedOnlyPhonemes)).toBe(true);
  });

  it('is false while the next step can start, whatever is missing after it', () => {
    expect(waits({}, audioWithout('ph:u', 'syl:ma'))).toBe(false);
    expect(waits(progressOf(...vowelsPassing), audioWithout('syl:mo', 'ph:l'))).toBe(false);
    expect(waits(progressOf(...vowelsPassing))).toBe(false);
  });

  it('is true in the middle of a family whose next syllable is not recorded', () => {
    const begun = withM(passingItem('syl:ma'));
    expect(waits(begun, audioWithout('syl:mo'))).toBe(true);
    expect(waits(begun, audioWithout('ph:m'))).toBe(true);
    expect(waits(begun)).toBe(false);
  });

  it('is true while the gate waits for a letter whose recording was deleted', () => {
    const learningY = progressOf(
      ...vowelsPassing.filter(({ id }) => id !== 'letter:y'),
      item('letter:y'),
    );
    expect(waits(learningY, audioWithout('ph:y'))).toBe(true);
    expect(waits(learningY)).toBe(false);
    // the letter has passed already, or its family goes on without the gate
    expect(waits(progressOf(...vowelsPassing), audioWithout('ph:y'))).toBe(false);
    expect(waits(withM(item('syl:ma')), audioWithout('ph:y'))).toBe(false);
  });

  it('is false at the end of the program', () => {
    expect(waits(everything, recordedOnlyPhonemes)).toBe(false);
  });

  it('agrees with the checkpoint: it refuses for missing audio exactly then', () => {
    const states = [{}, progressOf(...vowelsPassing), withM(passingItem('syl:ma')), everything];
    const sounds = [allAudio, recordedOnlyPhonemes, audioWithout('syl:mo'), audioWithout('ph:a')];
    for (const progress of states) {
      for (const audio of sounds) {
        const { decision } = decideNewMaterial(input({ progress, audio }));
        const refused = decision.kind === 'none' && decision.reason === 'missingAudio';
        expect(waits(progress, audio)).toBe(refused);
      }
    }
  });
});

describe('levels 6 and 7: steps without a letter, soft groups, loose syllables', () => {
  const later = LATER_CONTENT.steps.slice(CONTENT.steps.length);
  /** Everything of the program up to the given step, that step included. */
  const upTo = (id: string, ...extra: ItemProgress[]): ProgressMap => {
    const steps = LATER_CONTENT.steps.slice(
      0,
      LATER_CONTENT.steps.findIndex((step) => step.id === id) + 1,
    );
    return progressOf(
      ...steps.flatMap((step) => [
        ...(step.letter === null ? [] : [passingItem(step.letter)]),
        ...step.syllables.map((syllable) => passingItem(syllable)),
      ]),
      ...extra,
    );
  };
  const available = (progress: ProgressMap) => {
    const old = new Set(CONTENT.words.map((w) => w.id));
    return availableWords(LATER_INDEX, progress, TODAY, PARAMS).filter((id) => !old.has(id));
  };

  it('starts a step of syllables with the first of them, and brings two a day', () => {
    const before = upTo('step:c');
    expect(programStatus(LATER_INDEX, before).nextStep?.step.id).toBe('step:clusters');
    expect(programStatus(LATER_INDEX, before).continuation).toBe(false);
    const { decision } = decideNewMaterial(input({ index: LATER_INDEX, progress: before }));
    expect(decision).toEqual({
      kind: 'newStep',
      step: 'step:clusters',
      items: ['syl:glo', 'syl:tle'],
    });
    const status = programStatus(LATER_INDEX, upTo('step:c', item('syl:glo')));
    expect(status.continuation).toBe(true);
    expect(status.currentLevel).toBe('6');
  });

  it('teaches a vowel letter together with its syllables (Ó)', () => {
    const met = upTo('step:l-stroke', passingItem('word:maly'));
    const { decision } = decideNewMaterial(input({ index: LATER_INDEX, progress: met }));
    expect(decision).toEqual({
      kind: 'newStep',
      step: 'step:o-acute',
      items: ['letter:ó', 'syl:mó', 'syl:ló'],
    });
    // the letter alone (marked as known by the parent) does not start the step
    const known = programStatus(LATER_INDEX, upTo('step:l-stroke', item('letter:ó')));
    expect(known.nextStep).toMatchObject({ started: false, complete: false });
  });

  it('knows a soft group or the soft I from the first syllable of its step on', () => {
    const glyphs = (progress: ProgressMap) => introducedGlyphs(LATER_INDEX, progress);
    expect(glyphs(upTo('step:cz')).has(SOFT_I)).toBe(false);
    expect(glyphs(upTo('step:cz', item('syl:mia'))).has(SOFT_I)).toBe(true);
    // LEĆ opens the step of Ć; only CI shows how the soft sound is written before a vowel
    const begun = [item('letter:ć'), item('syl:leć')];
    expect(glyphs(upTo('step:soft-i', ...begun)).has('CI')).toBe(false);
    expect(glyphs(upTo('step:soft-i', ...begun, item('syl:ci'))).has('CI')).toBe(true);
  });

  it('shows a word with a loose syllable when the step it waits for is complete', () => {
    // ŁA is introduced, but the step (ŁA, MAŁ) is not finished
    const letter = item('letter:ł', { introducedAt: YESTERDAY });
    const open = item('syl:ła', { introducedAt: YESTERDAY });
    expect(available(upTo('step:clusters', letter, open))).toEqual([]);
    const closed = item('syl:mał', { introducedAt: YESTERDAY });
    expect(available(upTo('step:clusters', letter, open, closed))).toEqual(['word:maly']);
    // G7: not on the day of the last introduction
    const today = item('syl:mał', { introducedAt: TODAY });
    expect(available(upTo('step:clusters', letter, open, today))).toEqual([]);
  });

  it('waits for every part and grapheme, and lists the words of the newest step first', () => {
    const seen = later.map((step) => [step.id, available(upTo(step.id))]);
    expect(Object.fromEntries(seen)).toEqual({
      'step:clusters': [],
      'step:l-stroke': ['word:maly'],
      'step:o-acute': ['word:mol', 'word:maly'],
      'step:cz': ['word:mol', 'word:maly'],
      'step:soft-i': ['word:tlomia', 'word:mol', 'word:maly'],
      'step:c-acute': ['word:ciocia', 'word:lacma', 'word:tlomia', 'word:mol', 'word:maly'],
    });
  });

  it('counts the words of the last step still to meet, also when no step comes after it', () => {
    const left = (id: string, ...met: ItemProgress[]) =>
      wordsToMeet(
        { index: LATER_INDEX, progress: upTo(id, ...met), audio: allAudio, params: PARAMS },
        TODAY,
      );
    expect(left('step:cz')).toBe(0);
    expect(left('step:soft-i')).toBe(1);
    expect(left('step:soft-i', item('word:tlomia'))).toBe(0);
    expect(left('step:c-acute')).toBe(2);
    expect(left('step:c-acute', item('word:ciocia'), item('word:maly'))).toBe(1);
    expect(left('step:c-acute', item('word:ciocia'), item('word:lacma'))).toBe(0);
  });

  it('never shows a word with a grapheme that no step teaches', () => {
    const index = indexContent({
      ...LATER_CONTENT,
      steps: LATER_CONTENT.steps.filter((step) => step.id !== 'step:c-acute'),
    });
    expect(index.wordNeeds.has('word:ciocia')).toBe(false);
    expect(index.wordNeeds.has('word:mol')).toBe(true);
  });
});
