import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { AudioAvailability, EngineContext } from '../../src/engine/types';
import { loadAlbum, openSession, todaySession, type RunnerDeps } from '../../src/session/runner';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { attemptRecord } from '../storage/fixtures';
import { answerLikeScreen } from './answerTask.helper';

const index = indexContent(curriculum);
const allAudio: AudioAvailability = { has: () => true, isRecorded: () => true };
const noAudio: AudioAvailability = { has: () => false, isRecorded: () => false };

function setup(audio: AudioAvailability = allAudio) {
  const repository = createMemoryRepository();
  let now = Date.UTC(2026, 11, 21, 9);
  let today = '2026-12-21';
  const ctx: EngineContext = { index, params: DEFAULT_ENGINE_PARAMS, audio };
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

async function playWhole(deps: RunnerDeps, tick: (ms: number) => number) {
  const handle = await openSession(deps);
  if (handle === null) throw new Error('no session');
  const exercises: string[] = [];
  let active = 0;
  for (;;) {
    const step = await handle.next(active);
    if (step.kind === 'end') {
      await handle.finish();
      return { handle, exercises, reason: step.reason };
    }
    exercises.push(step.task.exercise);
    const at = tick(4000);
    active += 4000;
    await handle.answer(answerLikeScreen(step.task, handle.id, deps.today(), at));
  }
}

describe('session runner', () => {
  it('plays a whole first session and closes the day', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    expect(await todaySession(deps)).toBe('regular');
    // the first day is short: A and the E0 side path (G8)
    const { exercises, reason } = await playWhole(deps, tick);
    expect(reason).toBe('noMaterial');
    expect(exercises[0]).toBe('E1_INTRO_LETTER');
    expect(await todaySession(deps)).toBe('doneForToday');
    expect(await openSession(deps)).toBeNull();
    const snapshot = await repository.loadSnapshot('2026-01-01');
    expect(snapshot.sessionState).toBeNull();
    expect(snapshot.sessions[0]?.endedAt).not.toBeNull();
    expect(snapshot.progress.length).toBeGreaterThan(0);
    expect(snapshot.attempts.length).toBeGreaterThan(0);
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
    const album = (await loadAlbum(deps)).letters.map((l) => l.id);
    expect(album.length).toBeGreaterThan(3);
    expect([...named].sort()).toEqual([...album].sort());
  });

  it('the map belongs to a new session and can be switched off', async () => {
    const { deps, repository } = setup();
    await repository.open();
    const handle = await openSession(deps);
    // the first land: levels 1-5
    expect(handle?.map?.islands).toHaveLength(
      curriculum.steps.findIndex((step) => step.level === '6'),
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

  it('a session that cannot be resumed keeps the day until its replacement is stored', async () => {
    const { deps, repository } = setup();
    await repository.open();
    const first = await openSession(deps);
    await first?.next(0);
    await repository.commit({ sessionState: null }); // e.g. changed content after an update
    // the app is closed right after opening the replacement
    const second = await openSession(deps);
    expect(await todaySession(deps)).toBe('resume');
    await second?.next(0);
    const { sessions } = await repository.loadSnapshot('2026-12-21');
    expect(sessions.map((s) => [s.id, s.endedAt === null])).toEqual([
      ['2026-12-21#1', false],
      ['2026-12-21#2', true],
    ]);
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

  it('a running session does not carry what the days before it decided', async () => {
    const { deps, tick, repository, setDay } = setup();
    for (let day = 0; day < 4; day++) {
      setDay(day);
      await playWhole(deps, tick);
    }
    setDay(4);
    const handle = await openSession(deps);
    await handle?.next(0);
    const { sessions, sessionState } = await repository.loadSnapshot('2026-01-01');
    // the records keep it (the panel shows it), the state written with every answer does not
    expect(sessions.some((s) => s.checkpoint !== null)).toBe(true);
    expect(sessionState?.sessions).toHaveLength(4);
    expect(sessionState?.sessions.every((s) => s.checkpoint === null)).toBe(true);
  });

  it('an extra session runs when the parent allowed it today', async () => {
    const { deps, tick, repository } = setup();
    await repository.open();
    await playWhole(deps, tick);
    const { settings } = await repository.loadSnapshot('2026-12-21');
    await repository.commit({ settings: { ...settings, extraSessionDate: '2026-12-21' } });
    expect(await todaySession(deps)).toBe('extra');
    const { handle, reason } = await playWhole(deps, tick);
    expect(handle.kind).toBe('extra');
    expect(handle.id).toBe('2026-12-21#2');
    expect(['complete', 'noMaterial']).toContain(reason);
    expect(await todaySession(deps)).toBe('doneForToday');
  });
});
