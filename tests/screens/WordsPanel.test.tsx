import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../src/platform/photo', () => ({ shrinkPhoto: vi.fn() }));

import { AudioServicesContext } from '../../src/audio/audioServices';
import { shrinkPhoto } from '../../src/platform/photo';
import { curriculum } from '../../src/content/curriculum';
import type { PersonalWord } from '../../src/content/personalWords';
import type { ItemId, ItemProgress } from '../../src/engine/types';
import { WordsPanel } from '../../src/screens/parent/WordsPanel';
import { CONTENT_INDEX } from '../../src/session/runnerDeps';
import { createWordStore, WordStoreContext } from '../../src/session/wordStore';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import type { RecordingKey } from '../../src/storage/types';
import { DB_LIMIT_MS } from '../../src/storage/withLimit';
import { item, masteredItem, TODAY } from '../engine/fixtures';
import { DRAWING, own } from '../personalWords.helper';
import { recordingServices, WAV } from './recordingServices.helper';

const ZOSIA = own('ZOSIA', { createdAt: 1 });
const BRUNO = own('BRUNO', { createdAt: 2 });

interface Stored {
  words?: readonly PersonalWord[];
  progress?: readonly ItemProgress[];
  recorded?: readonly RecordingKey[];
}

async function setup({ words = [], progress = [], recorded = [] }: Stored = {}) {
  const repository = createMemoryRepository();
  for (const word of words) await repository.putWord(word);
  for (const key of recorded) await repository.putRecording({ key, ...WAV, recordedAt: 1 });
  await repository.commit({ progress });
  const services = recordingServices(repository);
  const store = createWordStore(repository, CONTENT_INDEX, services.recordings);
  render(
    <RepositoryContext.Provider value={repository}>
      <AudioServicesContext.Provider value={services}>
        <WordStoreContext.Provider value={store}>
          <WordsPanel countdownMs={0} />
        </WordStoreContext.Provider>
      </AudioServicesContext.Provider>
    </RepositoryContext.Provider>,
  );
  await screen.findByTestId('words-panel');
  return { repository, store, ...services };
}

/** The bytes of the photos: Vitest takes any two ArrayBuffers for equal. */
const photosOf = (words: readonly PersonalWord[]) =>
  words.map(({ picture }) => (picture.kind === 'photo' ? [...new Uint8Array(picture.bytes)] : []));

const button = (name: RegExp | string) => screen.getByRole('button', { name });
const tap = (name: RegExp | string) => fireEvent.click(button(name));
const type = (text: string) =>
  fireEvent.change(screen.getByLabelText('Słowo'), { target: { value: text } });
const tiles = () => screen.getAllByTestId('word-tile').map((tile) => tile.textContent);
const entry = ({ id }: PersonalWord) => within(screen.getByTestId(`own-${id}`));
const recordingRow = (key: string) => within(screen.getByTestId(`rec-${key}`));

describe('WordsPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00`) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.mocked(shrinkPhoto).mockReset();
  });

  it('adds a name: the app divides it, and the list asks for its recordings', async () => {
    const { store } = await setup();
    expect(screen.getByText('Nie ma tu jeszcze żadnego słowa.')).toBeInTheDocument();
    tap('Dodaj słowo');
    type(' Bruno ');
    expect(tiles()).toEqual(['BRU', 'NO']);
    expect(button('Zapisz słowo')).toBeDisabled(); // no picture yet
    tap('Wybierz rysunek z aplikacji');
    tap('pies');
    tap('Zapisz słowo');
    await screen.findByTestId(`own-${BRUNO.id}`);
    expect(store.getWords()).toEqual([
      { ...BRUNO, picture: DRAWING, createdAt: new Date(`${TODAY}T10:00:00`).getTime() },
    ]);
    // NO has a file, BRU is nowhere in the program
    expect(entry(BRUNO).getByText(/Nagraj jeszcze: BRUNO, BRU\./)).toBeInTheDocument();
    expect(recordingRow('syl:bru').getByText('jak w słowie BRUNO')).toBeInTheDocument();
    expect(screen.queryByTestId('rec-syl:no')).toBeNull();
  });

  it('the parent moves the cuts, but cannot divide a letter made of two signs', async () => {
    const { store } = await setup();
    tap('Dodaj słowo');
    type('Zuzia');
    expect(tiles()).toEqual(['ZU', 'ZIA']);
    const gap = (between: string) => button(`Podział między ${between}`);
    expect(gap('U i ZI')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Podział między Z i I' })).toBeNull();
    fireEvent.click(gap('U i ZI'));
    expect(tiles()).toEqual(['ZUZIA']);
    expect(screen.getByRole('alert')).toHaveTextContent('co najmniej na dwa kafelki');
    fireEvent.click(gap('U i ZI'));
    fireEvent.click(screen.getByRole('checkbox', { name: /To imię albo nazwa/ }));
    tap('To są…');
    tap('Wybierz rysunek z aplikacji');
    tap('kot');
    tap('Zapisz słowo');
    await screen.findByTestId('own-word:my-zuzia');
    expect(store.getWords()).toMatchObject([
      { text: 'ZUZIA', parts: ['ZU', 'ZIA'], name: false, number: 'pl' },
    ]);
  });

  it.each([
    ['Max', /Liter Q, V i X nie ma/],
    ['Babcia Ola', /jedno słowo z samych polskich liter/],
    ['René', /takich jak é/],
    ['A', /od 2 do 12 liter/],
    ['mama', /Program sam uczy tego słowa/],
    ['zosia', /już na liście/],
  ])('says why „%s” cannot be added', async (text, reason) => {
    await setup({ words: [ZOSIA] });
    tap('Dodaj słowo');
    type(text);
    expect(screen.getByRole('alert')).toHaveTextContent(reason);
    expect(screen.queryAllByTestId('word-tile')).toEqual([]);
    expect(button('Zapisz słowo')).toBeDisabled();
  });

  const choosePhoto = (name = 'IMG_1.jpg') =>
    fireEvent.change(screen.getByTestId('word-photo'), {
      target: { files: [new File([new Uint8Array([1])], name, { type: 'image/jpeg' })] },
    });

  it('stores the small copy of a photo; one that cannot be read leaves the earlier one', async () => {
    const { store } = await setup();
    tap('Dodaj słowo');
    type('Zosia');
    const small = { bytes: new Uint8Array([7]).buffer, mimeType: 'image/jpeg' };
    vi.mocked(shrinkPhoto).mockResolvedValueOnce(small).mockResolvedValueOnce(null);
    choosePhoto();
    await waitFor(() => expect(button('Zapisz słowo')).toBeEnabled());
    expect(vi.mocked(shrinkPhoto).mock.calls[0]?.[0]).toHaveProperty('name', 'IMG_1.jpg');
    choosePhoto('IMG_2.heic');
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się odczytać');
    tap('Zapisz słowo');
    await screen.findByTestId(`own-${ZOSIA.id}`);
    expect(store.getWords()).toMatchObject([{ picture: { mimeType: 'image/jpeg' } }]);
    expect(photosOf(store.getWords())).toEqual([[7]]);
  });

  describe('the picture chosen last is the one that stays', () => {
    const small = (byte: number) => ({
      bytes: new Uint8Array([byte]).buffer,
      mimeType: 'image/jpeg',
    });
    type Photo = Awaited<ReturnType<typeof shrinkPhoto>>;
    /** Photos that take their time: each call of the list finishes one. */
    const slowPhotos = () => {
      const finish: ((photo: Photo) => void)[] = [];
      vi.mocked(shrinkPhoto).mockImplementation(
        () => new Promise((resolve) => finish.push(resolve)),
      );
      return (i: number, photo: Photo) =>
        act(async () => {
          finish[i]?.(photo);
          await Promise.resolve();
        });
    };
    const pickDog = () => {
      tap('Wybierz rysunek z aplikacji');
      tap('pies');
    };

    it('a drawing, over a photo that is still being made smaller', async () => {
      const { store } = await setup();
      const finish = slowPhotos();
      tap('Dodaj słowo');
      type('Zosia');
      choosePhoto();
      expect(button('Zapisz słowo')).toBeDisabled();
      pickDog();
      expect(button('Zapisz słowo')).toBeEnabled();
      await finish(0, small(1));
      tap('Zapisz słowo');
      await screen.findByTestId(`own-${ZOSIA.id}`);
      expect(store.getWords()).toMatchObject([{ picture: DRAWING }]);
    });

    it('the second photo, over a slower first one', async () => {
      const { store } = await setup();
      const finish = slowPhotos();
      tap('Dodaj słowo');
      type('Zosia');
      choosePhoto('IMG_1.jpg');
      choosePhoto('IMG_2.jpg');
      await finish(1, small(2));
      await finish(0, small(1));
      tap('Zapisz słowo');
      await screen.findByTestId(`own-${ZOSIA.id}`);
      expect(photosOf(store.getWords())).toEqual([[2]]);
    });

    it('a drawing instead of a photo that cannot be read: nothing is wrong any more', async () => {
      await setup();
      tap('Dodaj słowo');
      type('Zosia');
      vi.mocked(shrinkPhoto).mockResolvedValueOnce(null);
      choosePhoto('IMG_1.heic');
      expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się odczytać');
      pickDog();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(button('Zapisz słowo')).toBeEnabled();
    });
  });

  it('takes the name of a child called Mikołaj, though the program teaches this word', async () => {
    await setup();
    tap('Dodaj słowo');
    type('Mikołaj');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(tiles()).toEqual(['MI', 'KO', 'ŁAJ']);
  });

  it('changes everything but the spelling', async () => {
    const { store } = await setup({ words: [ZOSIA, BRUNO] });
    fireEvent.click(entry(ZOSIA).getByRole('button', { name: 'Zmień' }));
    expect(screen.queryByLabelText('Słowo')).toBeNull();
    fireEvent.click(button('Podział między Z i O'));
    tap('Wybierz rysunek z aplikacji');
    tap('kot');
    tap('Zapisz słowo');
    await screen.findByTestId(`own-${ZOSIA.id}`);
    expect(store.getWords()).toEqual([
      { ...ZOSIA, parts: ['Z', 'O', 'SIA'], picture: { kind: 'drawing', hexcode: '1F408' } },
      BRUNO,
    ]);
    fireEvent.click(entry(BRUNO).getByRole('button', { name: 'Zmień' }));
    fireEvent.click(button('Podział między B i R'));
    tap('Anuluj');
    expect(store.getWords()[1]).toEqual(BRUNO);
  });

  it('deletes a word after a question, with its recordings', async () => {
    const { store, recordings } = await setup({
      words: [ZOSIA, BRUNO],
      recorded: [BRUNO.id, 'syl:bru', 'ph:o'],
    });
    fireEvent.click(entry(BRUNO).getByRole('button', { name: 'Usuń słowo' }));
    expect(entry(BRUNO).getByText('Usunąć słowo, jego obrazek i nagranie?')).toBeInTheDocument();
    fireEvent.click(entry(BRUNO).getByRole('button', { name: 'Anuluj' }));
    expect(store.getWords()).toHaveLength(2);
    fireEvent.click(entry(BRUNO).getByRole('button', { name: 'Usuń słowo' }));
    fireEvent.click(entry(BRUNO).getByRole('button', { name: 'Tak, usuń' }));
    await waitFor(() => expect(screen.queryByTestId(`own-${BRUNO.id}`)).toBeNull());
    expect(store.getWords()).toEqual([ZOSIA]);
    expect([...recordings.getKeys()]).toEqual(['ph:o']);
  });

  it('tells how far the child is with each word', async () => {
    const known = (...ids: ItemId[]) => ids.map((id) => masteredItem(id));
    const [ALA, OLA, LILA, LOLA] = ['ALA', 'OLA', 'LILA', 'LOLA'].map((text, i) =>
      own(text, { createdAt: i }),
    ) as [PersonalWord, PersonalWord, PersonalWord, PersonalWord];
    await setup({
      words: [ALA, OLA, LILA, LOLA, BRUNO],
      recorded: [ALA.id, OLA.id, LILA.id, LOLA.id],
      progress: [
        ...known('letter:a', 'letter:l', 'letter:i', 'syl:la', 'syl:li', 'syl:lo'),
        item('letter:o', { masteredAt: null }),
        item(LILA.id, { box: 1 }),
        masteredItem(LOLA.id),
      ],
    });
    const stages: [PersonalWord, RegExp][] = [
      [ALA, /pojawi się w jednej z najbliższych sesji/],
      [OLA, /Czeka na literę: O\. Dostępne od poziomu 2 z 7 \(dziecko jest na poziomie 1\)\./],
      [LILA, /W nauce\./],
      [LOLA, /Opanowane\./],
      [BRUNO, /Czeka na litery: B, R, U, N, O\. Dostępne od poziomu 6 z 7 \(/],
    ];
    for (const [word, stage] of stages) expect(entry(word).getByText(stage)).toBeInTheDocument();
    expect(entry(ALA).queryByText(/Nagraj jeszcze/)).toBeNull();
    // the tile A is a letter of the program, recorded in the other tab; O has time
    expect(entry(ALA).getByText(/Brakuje nagrań głosek: A\./)).toBeInTheDocument();
    expect(entry(OLA).queryByText(/Brakuje nagrań/)).toBeNull();
  });

  it('says what else a word waits for when the level is the one the child is on', async () => {
    const [ANIA, KRYSTYNA] = [own('ANIA', { createdAt: 1 }), own('KRYSTYNA', { createdAt: 2 })];
    // up to the first step of level 6: every letter of ANIA, but not its NI
    const last = curriculum.steps.findIndex(({ id }) => id === 'step:clusters');
    const taught = curriculum.steps
      .slice(0, last + 1)
      .flatMap((step): ItemId[] => [
        ...(step.letter ? [step.letter] : []),
        ...step.syllables,
        ...step.small,
      ]);
    await setup({
      words: [ANIA, KRYSTYNA],
      progress: taught.map((id) =>
        id === 'letter:r' ? item(id, { masteredAt: null }) : masteredItem(id),
      ),
    });
    const said = (word: PersonalWord, text: RegExp) => entry(word).getByText(text);
    expect(said(ANIA, /^Litery już opanowane\. .* na tym poziomie/)).toBeInTheDocument();
    expect(entry(ANIA).queryByText(/Dostępne od poziomu/)).toBeNull();
    expect(said(KRYSTYNA, /^Czeka na literę: R\.$/)).toBeInTheDocument();
  });

  it('a word the program teaches by now, or a damaged one, says so and can be deleted', async () => {
    const MAMA = own('MAMA', { createdAt: 1 });
    const damaged = { ...BRUNO, parts: ['BRU', 'NA'] };
    const { store } = await setup({ words: [MAMA, damaged] });
    expect(entry(MAMA).getByText(/Program sam uczy już tego słowa/)).toBeInTheDocument();
    expect(entry(BRUNO).getByText(/jest uszkodzony/)).toBeInTheDocument();
    expect(screen.queryByTestId(`rec-${MAMA.id}`)).toBeNull();
    expect(entry(MAMA).queryByRole('button', { name: 'Zmień' })).toBeNull();
    fireEvent.click(entry(MAMA).getByRole('button', { name: 'Usuń słowo' }));
    fireEvent.click(entry(MAMA).getByRole('button', { name: 'Tak, usuń' }));
    await waitFor(() => expect(store.getWords()).toEqual([damaged]));
  });

  it('records the word right there; meanwhile it can be neither changed nor deleted', async () => {
    const { repository, record, player } = await setup({ words: [ZOSIA, BRUNO] });
    fireEvent.click(entry(BRUNO).getByRole('button', { name: 'Usuń słowo' }));
    let finish: () => void = () => undefined;
    record.mockImplementationOnce(async ({ beforeStart }) => {
      await beforeStart();
      await new Promise<void>((resolve) => (finish = resolve));
      return { kind: 'saved', audio: WAV };
    });
    fireEvent.click(recordingRow(ZOSIA.id).getByRole('button', { name: /Nagraj/ }));
    await recordingRow(ZOSIA.id).findByText('Mów teraz');
    expect(entry(ZOSIA).getByRole('button', { name: 'Zmień' })).toBeDisabled();
    expect(entry(ZOSIA).getByRole('button', { name: 'Usuń słowo' })).toBeDisabled();
    expect(button('Dodaj słowo')).toBeDisabled();
    // the question was asked before: the take of a deleted word would be stored after it
    expect(button('Tak, usuń')).toBeDisabled();
    act(() => finish());
    expect(await recordingRow(ZOSIA.id).findByText('Zapisano.')).toBeInTheDocument();
    expect(player.play).toHaveBeenCalledWith(ZOSIA.id);
    expect(await repository.getRecording(ZOSIA.id)).toMatchObject({ mimeType: 'audio/wav' });
    expect(entry(ZOSIA).getByText(/Nagraj jeszcze: SIA\./)).toBeInTheDocument();
    fireEvent.click(recordingRow('syl:sia').getByRole('button', { name: /Nagraj/ }));
    await recordingRow('syl:sia').findByText('Zapisano.');
    expect(entry(ZOSIA).queryByText(/Nagraj jeszcze/)).toBeNull();
  });

  it('a word that cannot be stored stays in the form', async () => {
    const { repository } = await setup();
    vi.spyOn(repository, 'putWord').mockRejectedValue(new DOMException('', 'QuotaExceededError'));
    tap('Dodaj słowo');
    type('Zosia');
    tap('Wybierz rysunek z aplikacji');
    tap('kot');
    tap('Zapisz słowo');
    expect(await screen.findByRole('alert')).toHaveTextContent('(QuotaExceededError)');
    expect(tiles()).toEqual(['ZO', 'SIA']);
    expect(button('Zapisz słowo')).toBeEnabled();
  });

  it('says that the database does not answer instead of an empty list', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    const repository = createMemoryRepository();
    repository.listWords = () => new Promise(() => undefined);
    const services = recordingServices(repository);
    const store = createWordStore(repository, CONTENT_INDEX, services.recordings);
    render(
      <RepositoryContext.Provider value={repository}>
        <AudioServicesContext.Provider value={services}>
          <WordStoreContext.Provider value={store}>
            <WordsPanel />
          </WordStoreContext.Provider>
        </AudioServicesContext.Provider>
      </RepositoryContext.Provider>,
    );
    expect(screen.queryByText('Nie ma tu jeszcze żadnego słowa.')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(DB_LIMIT_MS));
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się odczytać słów');
  });

  it('keeps a photo until another one is chosen', async () => {
    const { store } = await setup({ words: [ZOSIA] });
    fireEvent.click(entry(ZOSIA).getByRole('button', { name: 'Zmień' }));
    tap('To są…');
    tap('Zapisz słowo');
    await screen.findByTestId(`own-${ZOSIA.id}`);
    expect(store.getWords()).toEqual([{ ...ZOSIA, number: 'pl' }]);
    expect(photosOf(store.getWords())).toEqual(photosOf([ZOSIA]));
  });
});
