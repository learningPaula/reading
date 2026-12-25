import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AudioServicesContext, type AudioServices } from '../../src/audio/audioServices';
import { createRecordingStore } from '../../src/audio/recordingStore';
import { curriculum } from '../../src/content/curriculum';
import { indexContent, itemKindOf } from '../../src/content/index';
import { newProgress } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { ItemId } from '../../src/engine/types';
import { ProgressPanel } from '../../src/screens/parent/ProgressPanel';
import { SettingsPanel } from '../../src/screens/parent/SettingsPanel';
import { openSession, type RunnerDeps } from '../../src/session/runner';
import { RunnerDepsContext } from '../../src/session/runnerDeps';
import { applyStoredVolume, readSettings, updateSettings } from '../../src/session/settings';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { normalizeSettings } from '../../src/storage/types';
import { DB_LIMIT_MS } from '../../src/storage/withLimit';
import { answerLikeScreen } from '../session/answerTask.helper';
import { createTimedPlayer } from '../session/timedPlayer';

const TODAY = '2026-12-21';

async function setup(
  panel: 'settings' | 'progress',
  prepare?: (deps: RunnerDeps) => Promise<void>,
) {
  const repository = createMemoryRepository();
  await repository.open();
  let now = Date.UTC(2026, 11, 21, 9);
  const deps: RunnerDeps = {
    repository,
    ctx: {
      index: indexContent(curriculum),
      params: DEFAULT_ENGINE_PARAMS,
      audio: { has: () => true, isRecorded: () => true },
    },
    now: () => (now += 1000),
    today: () => TODAY,
    seed: () => 3,
  };
  await prepare?.(deps);
  const { player } = createTimedPlayer(10);
  const setVolume = vi.spyOn(player, 'setVolume');
  const services: AudioServices = {
    player,
    recordings: createRecordingStore(repository, () => undefined),
    record: vi.fn(),
  };
  const onOpenBackup = vi.fn();
  render(
    <AudioServicesContext.Provider value={services}>
      <RunnerDepsContext.Provider value={deps}>
        {panel === 'settings' ? <SettingsPanel onOpenBackup={onOpenBackup} /> : <ProgressPanel />}
      </RunnerDepsContext.Provider>
    </AudioServicesContext.Provider>,
  );
  await screen.findByTestId(`${panel}-panel`);
  return { deps, repository, setVolume, onOpenBackup, stored: () => readSettings(repository) };
}

async function play(deps: RunnerDeps) {
  const handle = await openSession(deps);
  if (!handle) throw new Error('no session');
  for (let step = await handle.next(0); step.kind === 'task'; step = await handle.next(0)) {
    await handle.answer(answerLikeScreen(step.task, handle.id, TODAY, deps.now()));
  }
  await handle.finish();
}

afterEach(cleanup);

describe('SettingsPanel', () => {
  it('stores every change at once and keeps the other fields', async () => {
    const { stored, setVolume } = await setup('settings');
    fireEvent.change(screen.getByLabelText('Imię dziecka'), { target: { value: 'Ola' } });
    fireEvent.click(screen.getByRole('button', { name: /Krótka/ }));
    fireEvent.click(screen.getByLabelText(/Pokazuj mapę/));
    expect(screen.getByLabelText(/z pisaniem/)).toBeChecked();
    fireEvent.click(screen.getByLabelText(/z pisaniem/));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0.5' } });
    expect(setVolume).toHaveBeenLastCalledWith(0.5);
    fireEvent.click(screen.getByTestId('known-letter:m'));
    await waitFor(async () =>
      expect(await stored()).toEqual({
        childName: 'Ola',
        sessionLength: 'short',
        showMap: false,
        tracing: false,
        volume: 0.5,
        knownLetters: ['letter:m'],
        letterCase: 'lower',
        oneSessionADay: false,
        extraSessionDate: null,
      }),
    );
    // a mark can be taken back
    fireEvent.click(screen.getByTestId('known-letter:m'));
    await waitFor(async () => expect((await stored()).knownLetters).toEqual([]));
  });

  it('the parent chooses the case and marks small letters; capitals only hides them (Z5)', async () => {
    const { stored } = await setup('settings');
    const choice = (name: string) => screen.getByTestId(`case-${name}`);
    expect(choice('lower')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByTestId(/^known-small:/)).toHaveLength(23);
    fireEvent.click(screen.getByTestId('known-small:o'));
    fireEvent.click(choice('upper'));
    expect(screen.queryAllByTestId(/^known-small:/)).toEqual([]);
    expect(screen.getAllByTestId(/^known-letter:/)).toHaveLength(39);
    // a mark made before is kept, for a parent who changes their mind
    await waitFor(async () =>
      expect(await stored()).toMatchObject({ letterCase: 'upper', knownLetters: ['small:o'] }),
    );
    fireEvent.click(choice('both'));
    expect(choice('both')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('known-small:o')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(async () => expect((await stored()).letterCase).toBe('both'));
  });

  it('no limit of sessions a day until the parent sets one', async () => {
    const { stored } = await setup('settings', play);
    const choice = (name: string) => screen.getByTestId(`sessions-${name}`);
    expect(choice('none')).toHaveAttribute('aria-pressed', 'true');
    expect(choice('one')).toHaveAttribute('aria-pressed', 'false');
    // under it, what ▶ does today: with a limit this session was the last one
    const status = await screen.findByTestId('today-status');
    expect(status).toHaveAttribute('data-today', 'regular');
    expect(status).toHaveTextContent('Ukończone: 1.');
    fireEvent.change(screen.getByLabelText('Imię dziecka'), { target: { value: 'Ola' } });
    fireEvent.click(choice('one'));
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'doneForToday'),
    );
    expect(screen.getByTestId('allow-extra')).toBeInTheDocument();
    expect(await stored()).toMatchObject({ oneSessionADay: true, childName: 'Ola' });
    fireEvent.click(choice('none'));
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'regular'),
    );
    expect(screen.queryByTestId('allow-extra')).toBeNull();
    expect(await stored()).toMatchObject({ oneSessionADay: false, childName: 'Ola' });
  });

  it('an extra session that could not be stored is no news once the limit is gone', async () => {
    const { repository } = await setup('settings', async (deps) => {
      await play(deps);
      await updateSettings(deps.repository, { oneSessionADay: true });
    });
    const allow = await screen.findByTestId('allow-extra');
    vi.spyOn(repository, 'commit').mockRejectedValueOnce(
      new DOMException('full', 'QuotaExceededError'),
    );
    fireEvent.click(allow);
    expect(await screen.findByRole('alert')).toHaveTextContent('QuotaExceededError');
    fireEvent.click(screen.getByTestId('sessions-none'));
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'regular'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a letter already in the program cannot be marked', async () => {
    await setup('settings', async ({ repository }) => {
      const a = newProgress('letter:a', 'letter', TODAY, 'engine', DEFAULT_ENGINE_PARAMS);
      await repository.commit({ progress: [a] });
    });
    expect(screen.getByTestId('known-letter:a')).toBeDisabled();
    expect(screen.getByTestId('known-letter:u')).toBeEnabled();
  });

  it('reset asks first, offers a backup, and keeps the settings', async () => {
    const { repository, stored, onOpenBackup } = await setup('settings', async (deps) => {
      await play(deps);
      await updateSettings(deps.repository, { childName: 'Ola', extraSessionDate: TODAY });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Usuń postęp…' }));
    const confirm = screen.getByTestId('reset-confirm');
    expect(confirm).toHaveTextContent('album z naklejkami');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Najpierw zrób kopię' }));
    expect(onOpenBackup).toHaveBeenCalledTimes(1);
    expect((await repository.loadSnapshot(TODAY)).sessions).toHaveLength(1);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Usuń postęp na zawsze' }));
    expect(await screen.findByText(/Postęp usunięty/)).toBeInTheDocument();
    const after = await repository.loadSnapshot('2026-01-01');
    expect([after.sessions, after.progress, after.attempts]).toEqual([[], [], []]);
    expect(await stored()).toMatchObject({ childName: 'Ola', extraSessionDate: null });
    // today's session is open again
    await waitFor(() =>
      expect(screen.getByTestId('today-status')).toHaveAttribute('data-today', 'regular'),
    );
  });

  it('says so when a change could not be stored', async () => {
    const { repository } = await setup('settings');
    vi.spyOn(repository, 'commit').mockRejectedValue(
      new DOMException('full', 'QuotaExceededError'),
    );
    fireEvent.click(screen.getByRole('button', { name: /Krótka/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('QuotaExceededError');
  });

  it('ends with a message when the database does not answer a change or the reset', async () => {
    const { repository } = await setup('settings');
    vi.useFakeTimers();
    let answer: () => void = () => undefined;
    try {
      vi.spyOn(repository, 'commit').mockReturnValue(new Promise((resolve) => (answer = resolve)));
      fireEvent.click(screen.getByRole('button', { name: /Krótka/ }));
      await act(() => vi.advanceTimersByTimeAsync(DB_LIMIT_MS));
      expect(screen.getByRole('alert')).toHaveTextContent('TimeoutError');

      fireEvent.click(screen.getByRole('button', { name: 'Usuń postęp…' }));
      fireEvent.click(screen.getByRole('button', { name: 'Usuń postęp na zawsze' }));
      await act(() => vi.advanceTimersByTimeAsync(DB_LIMIT_MS));
      expect(screen.getAllByRole('alert')).toHaveLength(2);
      expect(screen.getByRole('button', { name: /Usuń postęp/ })).toBeEnabled();
    } finally {
      answer(); // changes are stored one after another, also those of the next tests
      vi.useRealTimers();
    }
  });

  it('a reset that could not be stored leaves the progress', async () => {
    const { repository } = await setup('settings', async ({ repository: db, ctx }) => {
      await db.commit({
        progress: [newProgress('letter:a', 'letter', TODAY, 'engine', ctx.params)],
      });
    });
    vi.spyOn(repository, 'commit').mockRejectedValue(
      new DOMException('full', 'QuotaExceededError'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Usuń postęp…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Usuń postęp na zawsze' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Zmiana nie została zapisana');
    expect((await repository.loadSnapshot(TODAY)).progress).toHaveLength(1);
  });
});

describe('ProgressPanel', () => {
  it('shows letters, the child’s name, marked letters and today’s session', async () => {
    await setup('progress', async (deps) => {
      await play(deps);
      await updateSettings(deps.repository, { childName: 'Ola', knownLetters: ['letter:m'] });
      const at = deps.now();
      const tried = {
        at,
        date: TODAY,
        sessionId: `${TODAY}#1`,
        exercise: 'E2_FIND_LETTER',
      } as const;
      const answer = {
        target: 'letter:a',
        expected: null,
        chosen: 'letter:u',
        options: [],
      } as const;
      await deps.repository.commit({
        attempts: [90, 91, 92, 93].map((taskIndex) => ({
          ...tried,
          ...answer,
          chosen: taskIndex === 90 ? 'letter:u' : 'letter:a',
          correct: taskIndex !== 90,
          taskIndex,
          attemptNo: 1,
          hintUsed: false,
          responseMs: 900,
          scheduled: true,
        })),
      });
    });
    expect(screen.getByRole('heading', { name: 'Postęp: Ola' })).toBeInTheDocument();
    // the weekly report comes first once there is something to report
    expect(screen.getByTestId('week-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Literki' }));
    expect(screen.getAllByTestId(/^progress-letter:/)).toHaveLength(39);
    expect(screen.getByTestId('progress-letter:a')).toHaveAttribute('data-state', 'learning');
    expect(screen.getByTestId('progress-letter:a')).toHaveTextContent('75% (3 z 4)U 1×');
    expect(screen.getByTestId('progress-letter:m')).toHaveTextContent('zaznaczona jako znana');
    expect(screen.getByTestId('progress-letter:f')).toHaveAttribute('data-state', 'new');
    const day = screen.getByTestId('session-calendar').querySelector(`[data-date="${TODAY}"]`);
    expect(day).toHaveAttribute('data-day', 'done');
    expect(screen.queryByTestId('adventure-complete')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Sylaby \(0 z/ }));
    expect(screen.getByText(/Sylab jeszcze nie było/)).toBeInTheDocument();
  });

  it('before the first session shows the letters, and a week without anything', async () => {
    await setup('progress');
    expect(screen.getAllByTestId(/^progress-letter:/)).toHaveLength(39);
    fireEvent.click(screen.getByRole('button', { name: 'Tydzień' }));
    expect(screen.getByTestId('week-panel')).toHaveTextContent('nie było ukończonej sesji');
    expect(screen.getByTestId('week-panel')).toHaveTextContent('nowa literka A');
    expect(screen.getByRole('button', { name: 'Poprzedni tydzień' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Następny tydzień' })).toBeDisabled();
  });

  it('reports the week, compares it with the one before and goes back to it', async () => {
    const LAST_WEEK = '2026-12-17'; // Thursday; TODAY is Monday
    await setup('progress', async ({ repository }) => {
      const tried = (date: string, taskIndex: number, correct: boolean) => ({
        at: 1,
        date,
        sessionId: `${date}#1`,
        taskIndex,
        exercise: 'E2_FIND_LETTER' as const,
        target: 'letter:a' as const,
        expected: null,
        chosen: correct ? ('letter:a' as const) : ('letter:u' as const),
        options: [],
        correct,
        attemptNo: 1 as const,
        hintUsed: false,
        responseMs: 900,
        scheduled: true,
      });
      const finished = (date: string) => ({
        id: `${date}#1`,
        date,
        kind: 'regular' as const,
        length: 'normal' as const,
        startedAt: 1,
        endedAt: 2,
        endReason: 'complete' as const,
        tasks: 4,
        graded: 4,
        correct: 2,
        newStep: null,
        continuedStep: null,
        introduced: [],
        e0: { total: 0, correct: 0 },
        checkpoint: null,
        mastered: [],
      });
      const params = DEFAULT_ENGINE_PARAMS;
      await repository.commit({
        session: finished(LAST_WEEK),
        progress: [
          { ...newProgress('letter:a', 'letter', LAST_WEEK, 'engine', params), masteredAt: TODAY },
          newProgress('letter:u', 'letter', TODAY, 'engine', params),
        ],
        attempts: [
          ...[true, false, false, true].map((ok, i) => tried(LAST_WEEK, i, ok)),
          ...[true, true, true, false].map((ok, i) => tried(TODAY, i, ok)),
        ],
      });
      await repository.commit({ session: finished(TODAY) });
    });
    const week = () => screen.getByTestId('week-panel');
    expect(week()).toHaveTextContent('Tydzień 21–27 grudnia');
    expect(week()).toHaveTextContent('Dni z sesją1 (tydzień wcześniej: 1)');
    expect(week()).toHaveTextContent('75% z 4 (tydzień wcześniej: 50%)');
    expect(week()).toHaveTextContent('Nowelitery: U');
    expect(week()).toHaveTextContent('Opanowanelitery: A');
    expect(week()).toHaveTextContent('Co dalejnowa literka I');
    expect(week()).toHaveTextContent('poszukajcie razem „U” w książce');
    fireEvent.click(screen.getByRole('button', { name: 'Poprzedni tydzień' }));
    expect(week()).toHaveTextContent('Tydzień 14–20 grudnia');
    expect(week()).toHaveTextContent('50% z 4');
    expect(week()).toHaveTextContent('„A” z „U” 2×');
    expect(week()).toHaveTextContent('A (2 z 4)');
    expect(week()).toHaveTextContent('napisz na kartkach „A” i „U”, pomieszaj je');
    expect(week()).not.toHaveTextContent('Co dalej');
    expect(screen.getByRole('button', { name: 'Poprzedni tydzień' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Następny tydzień' }));
    expect(week()).toHaveAttribute('data-week', TODAY);
  });

  it('when a sentence was the hardest, the game without the tablet is to draw it', async () => {
    await setup('progress', async ({ repository }) => {
      const target = 'sent:mama_ma_lody' as const;
      await repository.commit({
        progress: [newProgress(target, 'sentence', TODAY, 'engine', DEFAULT_ENGINE_PARAMS)],
        attempts: [0, 1, 2].map((taskIndex) => ({
          at: 1,
          date: TODAY,
          sessionId: `${TODAY}#1`,
          taskIndex,
          exercise: 'E8_READ_SENTENCE' as const,
          target,
          expected: null,
          chosen: 'word:tata' as const,
          options: [],
          correct: false,
          attemptNo: 1 as const,
          hintUsed: false,
          responseMs: 900,
          scheduled: true,
        })),
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tydzień' }));
    const week = screen.getByTestId('week-panel');
    expect(week).toHaveTextContent('Nowezdania: MAMA MA LODY');
    expect(week).toHaveTextContent('NajtrudniejszeMAMA MA LODY (0 z 3)');
    expect(week).toHaveTextContent('napisz na kartce „MAMA MA LODY”, a dziecko');
  });

  it('small letters have a table of their own, unless the parent wants capitals only (Z5)', async () => {
    const learned = async ({ repository }: RunnerDeps) => {
      const at = (id: ItemId) =>
        newProgress(id, itemKindOf(id), TODAY, 'engine', DEFAULT_ENGINE_PARAMS);
      const early = curriculum.steps.filter(({ level }) => level < '5b');
      await repository.commit({
        progress: [
          ...early.flatMap(({ letter, syllables }) => [...(letter ? [letter] : []), ...syllables]),
          'small:o' as const,
        ].map(at),
      });
    };
    await setup('progress', learned);
    fireEvent.click(screen.getByRole('button', { name: 'Małe litery (1 z 23)' }));
    expect(screen.getAllByTestId(/^progress-small:/)).toHaveLength(23);
    expect(screen.getByTestId('progress-small:o')).toHaveAttribute('data-state', 'learning');
    expect(screen.getByTestId('progress-small:k')).toHaveAttribute('data-state', 'new');
    fireEvent.click(screen.getByRole('button', { name: 'Tydzień' }));
    expect(screen.getByTestId('week-panel')).toHaveTextContent('nowe małe litery: k, s');
    cleanup();

    await setup('progress', async (deps) => {
      await learned(deps);
      await updateSettings(deps.repository, { letterCase: 'upper' });
    });
    expect(screen.queryByRole('button', { name: /^Małe litery/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tydzień' }));
    expect(screen.getByTestId('week-panel')).toHaveTextContent('nowe sylaby: ');
    // what the child did learn stays in its week
    expect(screen.getByTestId('week-panel')).toHaveTextContent('małe litery: o');
  });

  it('a record that cannot be counted gives a message, not an empty tab', async () => {
    const broken = setup('progress', async (deps) => {
      await play(deps);
      const { attempts } = await deps.repository.loadSnapshot('2026-01-01');
      const [first] = attempts;
      if (!first) throw new Error('no attempts');
      await deps.repository.commit({
        attempts: [{ ...first, correct: false, attemptNo: 1, date: '2026-13-45' }],
      });
    });
    broken.catch(() => undefined); // there is no table to wait for
    expect(await screen.findByRole('alert')).toHaveTextContent('Baza danych');
  });

  it('tells the parent when the adventure is complete (M6)', async () => {
    await setup('progress', async ({ repository }) => {
      const all = [
        ...curriculum.letters.map((l) =>
          newProgress(l.id, 'letter', TODAY, 'engine', DEFAULT_ENGINE_PARAMS),
        ),
        ...curriculum.syllables.map((s) =>
          newProgress(s.id, 'syllable', TODAY, 'engine', DEFAULT_ENGINE_PARAMS),
        ),
        ...curriculum.smallLetters.map((s) =>
          newProgress(s.id, 'small', TODAY, 'engine', DEFAULT_ENGINE_PARAMS),
        ),
      ];
      await repository.commit({ progress: all });
    });
    expect(screen.getByTestId('adventure-complete')).toHaveTextContent('Koniec przygody');
  });
});

describe('settings store', () => {
  it('changes made at the same moment do not overwrite each other', async () => {
    const repository = createMemoryRepository();
    await repository.open();
    await Promise.all([
      updateSettings(repository, { childName: 'Ola' }),
      updateSettings(repository, { volume: 0.4 }),
      updateSettings(repository, { showMap: false }),
    ]);
    expect(await readSettings(repository)).toMatchObject({
      childName: 'Ola',
      volume: 0.4,
      showMap: false,
    });
    const setVolume = vi.fn();
    await applyStoredVolume(repository, { setVolume });
    expect(setVolume).toHaveBeenCalledWith(0.4);
  });

  it('a damaged record from a backup falls back to safe values', () => {
    const damaged = {
      volume: 'loud',
      sessionLength: 'long',
      knownLetters: null,
      childName: null,
      showMap: null,
      tracing: null,
      oneSessionADay: 'no',
      extraSessionDate: 5,
    } as unknown;
    expect(normalizeSettings(damaged as Parameters<typeof normalizeSettings>[0])).toMatchObject({
      volume: 1,
      sessionLength: 'normal',
      knownLetters: [],
      childName: '',
      showMap: true,
      tracing: true,
      oneSessionADay: false,
      extraSessionDate: null,
    });
    expect(normalizeSettings({ volume: 7 }).volume).toBe(1);
  });
});
