import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { progressRecords } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { AudioAvailability, ItemId, LetterCase } from '../../src/engine/types';
import {
  loadAlbum,
  openSession,
  startInfo,
  todaySession,
  type AppContext,
  type RunnerDeps,
} from '../../src/session/runner';
import { updateSettings } from '../../src/session/settings';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { SIMULATION_START, knownBefore } from '../simulation/simulate';
import { attemptRecord } from '../storage/fixtures';
import { answerLikeScreen } from './answerTask.helper';

const index = indexContent(curriculum);
const allAudio: AudioAvailability = { has: () => true, isRecorded: () => true };
const noAudio: AudioAvailability = { has: () => false, isRecorded: () => false };

function setup(audio: AudioAvailability = allAudio) {
  const repository = createMemoryRepository();
  let now = Date.UTC(2026, 11, 21, 9);
  let today = '2026-12-21';
  const ctx: AppContext = { index, params: DEFAULT_ENGINE_PARAMS, audio };
  const deps: RunnerDeps = {
    repository,
    ctx,
    now: () => now,
    today: () => today,
    seed: () => 42,
  };
  return {
    deps,
    repository,
    tick: (ms: number) => (now += ms),
    /** `days` after the first one. */
    setDay: (days: number) => {
      now = Date.UTC(2026, 11, 21 + days, 9);
      today = new Date(now).toISOString().slice(0, 10);
    },
    nextDay: () => {
      today = '2026-12-22';
      now += 24 * 3600_000;
    },
  };
}

async function playWhole(deps: RunnerDeps, tick: (ms: number) => number, wrong = false) {
  const handle = await openSession(deps);
  if (handle === null) throw new Error('no session');
  const exercises: string[] = [];
  const totals: number[] = [];
  let active = 0;
  for (;;) {
    const step = await handle.next(active);
    if (step.kind === 'end') {
      await handle.finish();
      return { handle, exercises, totals, reason: step.reason };
    }
    exercises.push(step.task.exercise);
    totals.push(step.total);
    const at = tick(4000);
    active += 4000;
    await handle.answer(answerLikeScreen(step.task, handle.id, deps.today(), at, wrong));
  }
}

describe('session runner', () => {
  it('plays a whole first session and closes it', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    expect(await todaySession(deps)).toBe('regular');
    // the first day is short: A and the E0 side path (G8)
    const { exercises, reason } = await playWhole(deps, tick);
    expect(reason).toBe('noMaterial');
    expect(exercises[0]).toBe('E1_INTRO_LETTER');
    const snapshot = await repository.loadSnapshot('2026-01-01');
    expect(snapshot.sessionState).toBeNull();
    expect(snapshot.sessions[0]?.endedAt).not.toBeNull();
    expect(snapshot.progress.length).toBeGreaterThan(0);
    expect(snapshot.attempts.length).toBeGreaterThan(0);
  });

  it('▶ always has another session, on the first day too (no limit)', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    const lengths: number[] = [];
    for (let n = 1; n <= 11; n++) {
      expect(await todaySession(deps)).toBe('regular');
      const { handle, exercises, reason } = await playWhole(deps, tick);
      expect(handle).toMatchObject({ kind: 'regular', id: `2026-12-21#${String(n)}` });
      expect(handle.lastToday).toBe(false);
      expect(handle.sticker()).toBe(n - 1);
      expect(['complete', 'noMaterial']).toContain(reason);
      lengths.push(exercises.length);
    }
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(4);
    expect(await loadAlbum(deps)).toMatchObject({ stickers: 11 });
    // the first three letters came on one day, one a session; the fourth waits for tomorrow
    const { progress, sessions } = await repository.loadSnapshot('2026-12-21');
    const letters = progress.filter(({ kind }) => kind === 'letter').map(({ id }) => id);
    expect(letters.sort()).toEqual(['letter:a', 'letter:i', 'letter:u']);
    expect(sessions.filter((s) => s.newStep !== null)).toHaveLength(3);
  });

  it('one session a day, when the parent wants it: then the day is done', async () => {
    const { deps, tick, repository, nextDay } = setup();
    await repository.open();
    await updateSettings(repository, { oneSessionADay: true });
    expect(await todaySession(deps)).toBe('regular');
    expect((await playWhole(deps, tick)).handle.lastToday).toBe(true);
    expect(await todaySession(deps)).toBe('doneForToday');
    expect(await openSession(deps)).toBeNull();
    // the limit lifted, and set again after another session
    await updateSettings(repository, { oneSessionADay: false });
    expect(await todaySession(deps)).toBe('regular');
    await playWhole(deps, tick);
    await updateSettings(repository, { oneSessionADay: true });
    expect(await openSession(deps)).toBeNull();
    nextDay();
    expect(await todaySession(deps)).toBe('regular');
  });

  it('one session a day: the one that replaces another is the last of the day too', async () => {
    const { deps, repository } = setup();
    await repository.open();
    await updateSettings(repository, { oneSessionADay: true });
    await (await openSession(deps))?.next(0);
    expect((await openSession(deps))?.lastToday).toBe(true);
    await repository.commit({ sessionState: null }); // e.g. changed content after an update
    expect((await openSession(deps))?.lastToday).toBe(true);
  });

  it('Start knows what ▶ does and how many stickers there are', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    expect(await startInfo(deps)).toMatchObject({ which: 'regular', stickers: 0 });
    await playWhole(deps, tick);
    expect(await startInfo(deps)).toMatchObject({ which: 'regular', stickers: 1 });
    await updateSettings(repository, { oneSessionADay: true });
    expect(await startInfo(deps)).toMatchObject({ which: 'doneForToday', stickers: 1 });
  });

  it('a new day brings a new regular session', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    await playWhole(deps, tick);
    for (const day of ['2026-12-22', '2026-12-23', '2026-12-24']) {
      deps.today = () => day;
      expect(await todaySession(deps)).toBe('regular');
      const { exercises } = await playWhole(deps, tick);
      expect(exercises.length).toBeGreaterThan(3);
      expect(exercises.length).toBeLessThanOrEqual(DEFAULT_ENGINE_PARAMS.session.length.normal);
    }
  });

  it('resumes an interrupted session with the same pending task and active time', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    await playWhole(deps, tick);
    deps.today = () => '2026-12-22';
    const first = await openSession(deps);
    if (first === null) throw new Error('no session');
    let pending = await first.next(0);
    for (let i = 0; i < 3 && pending.kind === 'task'; i++) {
      await first.answer(answerLikeScreen(pending.task, first.id, '2026-12-22', tick(3000)));
      pending = await first.next((i + 1) * 3000);
    }
    expect(await todaySession(deps)).toBe('resume');
    const again = await openSession(deps);
    if (again === null || pending.kind !== 'task') throw new Error('no resume');
    expect(again.id).toBe(first.id);
    expect(again.activeMs).toBe(9000);
    const step = await again.next(0);
    expect(step.kind === 'task' && step.task.id).toBe(pending.task.id);
  });

  it('writing switched off while a letter waits to be written: the session goes on without it', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    const first = await openSession(deps);
    const intro = await first?.next(0);
    if (first === null || intro?.kind !== 'task') throw new Error('no session');
    await first.answer(answerLikeScreen(intro.task, first.id, '2026-12-21', tick(1000)));
    const writing = { kind: 'task', index: 1, task: { exercise: 'E9_TRACE_LETTER' } };
    expect(await first.next(1000)).toMatchObject(writing);
    expect(await (await openSession(deps))?.next(1000)).toMatchObject(writing);
    await updateSettings(repository, { tracing: false });
    expect(await todaySession(deps)).toBe('resume');
    const again = await openSession(deps);
    const step = await again?.next(1000);
    expect(step).toMatchObject({
      kind: 'task',
      index: 1,
      task: { exercise: 'E0_FIRST_SOUND_PIC' },
    });
  });

  it('the number of dots is known from the start, or from the moment the new letters come', async () => {
    for (const [level, tracing, dots] of [
      ['5b', true, [21, 23]], // three small letters: decided after the warm-up
      ['6', true, [21]],
      ['6', false, [20]],
    ] as const) {
      const { deps, tick, repository } = setup();
      await repository.open();
      await updateSettings(repository, { tracing });
      const known = knownBefore(level, DEFAULT_ENGINE_PARAMS);
      await repository.commit({ progress: progressRecords(known) });
      const { totals } = await playWhole(deps, tick);
      expect([...new Set(totals)], level).toEqual(dots);
      expect(totals).toHaveLength(totals.at(-1) ?? 0);
    }
  });

  it('a wrong first answer is stored as two attempts', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    const handle = await openSession(deps);
    if (handle === null) throw new Error('no session');
    let step = await handle.next(0);
    while (step.kind === 'task' && !step.task.graded) {
      await handle.answer(answerLikeScreen(step.task, handle.id, '2026-12-21', tick(1000)));
      step = await handle.next(0);
    }
    if (step.kind !== 'task') throw new Error('no graded task');
    await handle.answer(answerLikeScreen(step.task, handle.id, '2026-12-21', tick(1000), true));
    const snapshot = await repository.loadSnapshot('2026-01-01');
    const logged = snapshot.attempts.filter((a) => a.taskIndex === step.task.index);
    expect(logged.map((a) => [a.attemptNo, a.correct])).toEqual([
      [1, false],
      [2, true],
    ]);
  });

  it('an error is stored at once and comes back with the interrupted task', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    await playWhole(deps, tick);
    deps.today = () => '2026-12-22';
    const first = await openSession(deps);
    if (first === null) throw new Error('no session');
    let step = await first.next(0);
    while (step.kind === 'task' && !step.task.graded) {
      await first.answer(answerLikeScreen(step.task, first.id, '2026-12-22', tick(1000)));
      step = await first.next(0);
    }
    if (step.kind !== 'task') throw new Error('no graded task');
    expect(step.attempts).toEqual([]);
    const error = answerLikeScreen(step.task, first.id, '2026-12-22', tick(1000), true).attempts[0];
    if (!error) throw new Error('no attempt');
    await first.logAttempt(error);

    const again = await openSession(deps);
    const resumed = await again?.next(0);
    expect(resumed?.kind === 'task' && resumed.attempts).toEqual([error]);
    // the engine's answer writes the same key again: no duplicate
    const { task } = step;
    await again?.answer(answerLikeScreen(task, first.id, '2026-12-22', tick(1000), true));
    const { attempts } = await repository.loadSnapshot('2026-12-22');
    const logged = attempts.filter((a) => a.taskIndex === task.index && a.sessionId === first.id);
    expect(logged.map((a) => a.attemptNo)).toEqual([1, 2]);
  });

  it('the sticker number stays the same in a repeated reward and matches the album', async () => {
    const { deps, tick, repository, nextDay } = setup();
    await repository.open();
    const totalLetters = curriculum.letters.length;
    expect(await loadAlbum(deps)).toMatchObject({ stickers: 0, letters: [], totalLetters });
    const first = await playWhole(deps, tick);
    expect(first.handle.sticker()).toBe(0);
    expect((await loadAlbum(deps)).stickers).toBe(1);
    nextDay();
    // the app is closed on the reward screen before the session was closed
    const second = await openSession(deps);
    if (second === null) throw new Error('no session');
    for (let step = await second.next(0); step.kind === 'task'; step = await second.next(0)) {
      await second.answer(answerLikeScreen(step.task, second.id, '2026-12-22', tick(1000)));
    }
    expect(second.sticker()).toBe(1);
    expect((await loadAlbum(deps)).stickers).toBe(1);
    const again = await openSession(deps);
    expect(again?.sticker()).toBe(1);
    expect(again?.map).toBeNull();
    await again?.finish();
    expect(again?.sticker()).toBe(1);
    expect((await loadAlbum(deps)).stickers).toBe(2);
  });

  it('letters marked as known enter the progress with the next new session, not before', async () => {
    const { deps, tick, repository, nextDay } = setup();
    await repository.open();
    const { settings } = await repository.loadSnapshot('2026-01-01');
    const known = [
      'letter:m',
      'letter:from-another-version',
      // a damaged backup
      ...['m', 'digraph:sz', 'syl:ma', null, 7],
    ] as (typeof settings.knownLetters)[0][];
    await repository.commit({ settings: { ...settings, knownLetters: known } });
    const handle = await openSession(deps);
    // opening alone stores nothing: the parent could still take the mark back
    expect((await repository.loadSnapshot('2026-01-01')).progress).toEqual([]);
    expect(handle?.map?.islands.find((i) => i.step === 'step:m')?.label).toBe('M');
    await handle?.next(0);
    const stored = (await repository.loadSnapshot('2026-01-01')).progress;
    expect(stored).toMatchObject([
      { id: 'letter:m', introducedBy: 'parent', box: 3, introducedAt: '2026-12-21' },
    ]);
    await playWhole(deps, tick);
    nextDay();
    await playWhole(deps, tick);
    // created once: the second session did not start it over
    const m = (await repository.loadSnapshot('2026-01-01')).progress.find(
      (p) => p.id === 'letter:m',
    );
    expect(m).toMatchObject({ introducedAt: '2026-12-21' });
    expect(m?.gradedCount).toBeGreaterThan(0);
  });

  it.each([
    ['resumed the next day', 0, false],
    ['replaced on the same day', 0, true],
    ['left while the clock was two months ahead', 60, false],
  ])('every mastered letter is named once: a session %s', async (_, aheadDays, replaced) => {
    const { deps, repository, tick, setDay } = setup();
    await repository.open();
    const named: string[] = [];
    for (let day = 0; day < 14; day++) {
      const leave = day === 5; // letters are mastered from the fourth day on
      setDay(day + (leave ? aheadDays : 0));
      const handle = await openSession(deps);
      if (handle === null) throw new Error('no session');
      for (let step = await handle.next(0); step.kind === 'task'; step = await handle.next(0)) {
        await handle.answer(answerLikeScreen(step.task, handle.id, deps.today(), tick(1000)));
      }
      if (leave) {
        expect(handle.newLetters().length).toBeGreaterThan(0);
        if (!replaced) continue;
        // an update of the app made the stored session unusable
        await repository.commit({ sessionState: null });
        const next = await playWhole(deps, tick);
        named.push(...next.handle.newLetters().map(({ letter }) => letter.id));
        continue;
      }
      named.push(...handle.newLetters().map(({ letter }) => letter.id));
      await handle.finish();
    }
    const album = (await loadAlbum(deps)).letters.map(({ letter }) => letter.id);
    expect(album.length).toBeGreaterThan(3);
    expect([...named].sort()).toEqual([...album].sort());
  });

  it('the map belongs to a new session and can be switched off', async () => {
    const { deps, repository } = setup();
    await repository.open();
    const handle = await openSession(deps);
    // the first land: levels 1-5
    expect(handle?.map?.islands).toHaveLength(
      curriculum.steps.findIndex((step) => step.level === '5b'),
    );
    const { settings } = await repository.loadSnapshot('2026-01-01');
    await repository.commit({ settings: { ...settings, showMap: false } });
    expect((await openSession(deps))?.map).toBeNull();
  });

  it('a hint given is stored at once and comes back with the interrupted task', async () => {
    const { deps, repository } = setup();
    await repository.open();
    const first = await openSession(deps);
    const step = await first?.next(0);
    expect(step?.kind === 'task' && step.hinted).toBe(false);
    await first?.logHint();
    const again = await openSession(deps);
    const resumed = await again?.next(0);
    expect(resumed?.kind === 'task' && resumed.hinted).toBe(true);
  });

  it('a session that cannot be resumed is open until its replacement is stored', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    const first = await openSession(deps);
    await first?.next(0);
    await repository.commit({ sessionState: null }); // e.g. changed content after an update
    // the app is closed right after opening the replacement
    const second = await openSession(deps);
    expect(await todaySession(deps)).toBe('resume');
    await second?.next(0);
    const { sessions } = await repository.loadSnapshot('2026-12-21');
    expect(sessions.map((s) => [s.id, s.endedAt === null, s.endReason])).toEqual([
      ['2026-12-21#1', false, 'replaced'],
      ['2026-12-21#2', true, null],
    ]);
    // it was no session of its own: one sticker, not two
    const { handle } = await playWhole(deps, tick);
    expect(handle.sticker()).toBe(0);
    expect((await loadAlbum(deps)).stickers).toBe(1);
  });

  it('without the audio for any task nothing is stored and the day stays open (G9)', async () => {
    const { deps, repository } = setup(noAudio);
    await repository.open();
    const handle = await openSession(deps);
    if (handle === null) throw new Error('no session');
    expect(await handle.next(0)).toEqual({ kind: 'end', reason: 'needsParent' });
    await handle.finish();
    expect((await repository.loadSnapshot('2026-01-01')).sessions).toEqual([]);
    expect(await todaySession(deps)).toBe('regular');
  });

  it('stores nothing more after the progress was reset under a running session', async () => {
    const { deps, tick, repository } = setup();
    const handle = await openSession(deps);
    const step = await handle?.next(0);
    if (!handle || step?.kind !== 'task') throw new Error('no task');
    await repository.resetProgress(); // in another window
    const result = answerLikeScreen(step.task, handle.id, deps.today(), tick(4000));
    const refused = { name: 'StorageReplacedError' };
    await expect(handle.logHint()).rejects.toMatchObject(refused);
    await expect(
      handle.logAttempt(attemptRecord('2026-12-21', handle.id, 0)),
    ).rejects.toMatchObject(refused);
    await expect(handle.answer(result)).rejects.toMatchObject(refused);
    await expect(handle.finish()).rejects.toMatchObject(refused);
    expect(await repository.exportAll()).toMatchObject({
      progress: [],
      attempts: [],
      sessions: [],
      sessionState: null,
    });
    expect(await openSession(deps)).not.toBeNull();
  });

  it('a running session carries only what the engine still reads of the past', async () => {
    const { deps, tick, repository, setDay } = setup();
    for (let day = 0; day < 6; day++) {
      setDay(day);
      for (let n = 0; n < 3; n++) await playWhole(deps, tick, day === 2);
    }
    setDay(6);
    await playWhole(deps, tick);
    const handle = await openSession(deps);
    await handle?.next(0);
    const { sessions, sessionState, attempts } = await repository.loadSnapshot('2026-01-01');
    // written with every answer, it must not grow with the sessions: 19 of them so far
    const carried = sessionState?.sessions ?? [];
    expect(sessions.some((s) => s.checkpoint !== null)).toBe(true);
    expect(carried.every((s) => s.checkpoint === null)).toBe(true);
    const left = sessions.filter(
      ({ id }) => id !== handle?.id && !carried.some((s) => s.id === id),
    );
    expect(left.length).toBeGreaterThan(5);
    for (const s of left) {
      expect(s).toMatchObject({ e0: { total: 0 }, heard: [], mastered: [] });
      expect(s.date).not.toBe(deps.today());
    }
    // of the tries the wrong ones: they tell which letters are mixed up
    expect(attempts.some((a) => a.correct)).toBe(true);
    expect(sessionState?.attempts).toEqual(attempts.filter((a) => !a.correct));
    expect(sessionState?.attempts.length).toBeGreaterThan(10);
  });

  it('an extra session runs when the parent allowed it today', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    await updateSettings(repository, { oneSessionADay: true });
    await playWhole(deps, tick);
    await updateSettings(repository, { extraSessionDate: '2026-12-21' });
    expect(await todaySession(deps)).toBe('extra');
    const { handle, reason } = await playWhole(deps, tick);
    expect(handle.kind).toBe('extra');
    expect(handle.id).toBe('2026-12-21#2');
    expect(['complete', 'noMaterial']).toContain(reason);
    expect(await todaySession(deps)).toBe('doneForToday');
  });
});

describe('capitals only, or small letters too (Z5)', () => {
  /** A child on level 5c: o, k, s, w, y and p are mastered, then come a, t and n. */
  async function onLevel5c() {
    const { deps, repository, tick } = setup();
    deps.today = () => SIMULATION_START;
    await repository.open();
    const known = progressRecords(knownBefore('5c', DEFAULT_ENGINE_PARAMS));
    await repository.commit({ progress: known });
    const stored = async () => (await repository.loadSnapshot(SIMULATION_START)).progress;
    return {
      deps,
      repository,
      tick,
      choose: async (letterCase: LetterCase) => {
        const { settings } = await repository.loadSnapshot(SIMULATION_START);
        await repository.commit({ settings: { ...settings, letterCase } });
      },
      smallLetters: async () => (await stored()).filter(({ kind }) => kind === 'small'),
      masteredSmall: known
        .filter(({ kind }) => kind === 'small')
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
    };
  }

  async function play(deps: RunnerDeps, tick: (ms: number) => number, tasks = 100) {
    const handle = await openSession(deps);
    if (handle === null) throw new Error('no session');
    const texts: string[] = [];
    for (let n = 0; n < tasks; n++) {
      const step = await handle.next(0);
      if (step.kind === 'end') break;
      texts.push(...step.task.display);
      await handle.answer(answerLikeScreen(step.task, handle.id, SIMULATION_START, tick(4000)));
    }
    return { handle, small: texts.filter((text) => text !== text.toUpperCase()) };
  }

  it('a parent who wants capitals only: nothing small is shown, and nothing learned is lost', async () => {
    const { deps, tick, choose, smallLetters, masteredSmall } = await onLevel5c();
    await choose('upper');
    const { handle, small } = await play(deps, tick);
    expect(small).toEqual([]);
    expect(
      handle.newLetters().filter((prize) => prize.prompt[0] !== 'phr:znasz_juz_literke'),
    ).toEqual([]);
    expect(await smallLetters()).toEqual(masteredSmall);
    // the stickers stay as they were
    const { letters } = await loadAlbum(deps);
    expect(letters.find(({ letter }) => letter.id === 'letter:o')?.small).toBe('o');
    expect(letters.find(({ letter }) => letter.id === 'letter:a')?.small).toBeNull();
  });

  it('by default the small letters go on; a reward with both names M, then M m', async () => {
    const { deps, tick, smallLetters } = await onLevel5c();
    const { handle, small } = await play(deps, tick);
    expect(small.length).toBeGreaterThan(10);
    const met = (await smallLetters()).map(({ id }) => id);
    expect(met).toEqual(expect.arrayContaining<ItemId>(['small:a', 'small:t', 'small:n']));
    // nothing was announced before: every mastered letter has its prize now
    const prizes = handle
      .newLetters()
      .map((prize) => `${prize.letter.glyph} ${prize.small ?? '-'} ${prize.prompt.join(' ')}`);
    expect(prizes).toHaveLength(new Set(prizes).size);
    expect(prizes.filter((prize) => prize.startsWith('O'))).toEqual([
      'O - phr:znasz_juz_literke ph:o',
      'O o phr:znasz_juz_mala_literke ph:o',
    ]);
  });

  it('a small letter that is known before its capital waits for it, and gets its prize then', async () => {
    const { deps, repository, tick, setDay } = setup();
    await repository.open();
    const { settings } = await repository.loadSnapshot('2026-12-21');
    await repository.commit({
      settings: { ...settings, knownLetters: ['small:a', 'small:m', 'small:t'] },
    });
    const prizes: string[] = [];
    for (let day = 0; day < 21; day++) {
      setDay(day);
      const { handle } = await playWhole(deps, tick);
      const inAlbum = (await loadAlbum(deps)).letters.map(({ letter }) => letter.id);
      for (const { letter, small } of handle.newLetters()) {
        expect(inAlbum).toContain(letter.id);
        prizes.push(`${letter.glyph}${small ?? ''}`);
      }
    }
    expect(prizes).toEqual(expect.arrayContaining(['A', 'Aa', 'M', 'Mm']));
    expect(prizes).toHaveLength(new Set(prizes).size);
  });

  it('a change in the middle of a session starts a new one, and nothing starts over', async () => {
    const { deps, repository, tick, choose, smallLetters, masteredSmall } = await onLevel5c();
    const first = await play(deps, tick, 3);
    await choose('upper');
    const second = await play(deps, tick, 3);
    expect(second.handle.id).not.toBe(first.handle.id);
    expect(second.small).toEqual([]);
    await choose('lower');
    const third = await play(deps, tick);
    expect(third.handle.id).not.toBe(second.handle.id);
    for (const { id, introducedAt } of masteredSmall) {
      const now = (await smallLetters()).find((record) => record.id === id);
      expect(now).toMatchObject({ introducedAt });
      expect(now?.masteredAt).not.toBeNull();
    }
    await third.handle.finish();
    const { sessions } = await repository.loadSnapshot(SIMULATION_START);
    expect(sessions.map(({ kind, endReason }) => [kind, endReason])).toEqual([
      ['regular', 'replaced'],
      ['regular', 'replaced'],
      ['regular', 'complete'],
    ]);
    expect((await loadAlbum(deps)).stickers).toBe(1);
  });

  it('a change that does not touch the letters keeps the session', async () => {
    const { deps, tick, choose } = await onLevel5c();
    const first = await play(deps, tick, 3);
    await choose('both');
    expect((await openSession(deps))?.id).toBe(first.handle.id);
  });
});
