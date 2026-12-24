import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { own } from '../tests/personalWords.helper';
import { openParentPanel } from './helpers';
import { answerTask } from './play';
import { seedHistory } from './seed';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** An iPad adds words only in the app opened from the home screen (G22). */
async function asInstalled(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
  });
}

/** A microphone that hears a steady tone: the take ends by itself after 3 s. */
async function withMicrophone(page: Page): Promise<void> {
  await page.addInitScript(() => {
    MediaDevices.prototype.getUserMedia = () => {
      const context = new AudioContext();
      const tone = context.createOscillator();
      const microphone = context.createMediaStreamDestination();
      tone.connect(microphone);
      tone.start();
      return Promise.resolve(microphone.stream);
    };
  });
}

/** What the camera wrote next to the picture (as GPSDateStamp, a text). */
const PLACE = '51.1079N17.0385E';

/**
 * A photo as a camera stores it when the tablet is held upright: the picture lies on its side, and
 * the EXIF says how to turn it and where it was taken. Turned, it is red above and blue below.
 */
async function cameraPhoto(page: Page): Promise<Buffer> {
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1600, 1200];
    const c = canvas.getContext('2d');
    if (c === null) throw new Error('no canvas');
    c.fillStyle = '#d02020';
    c.fillRect(0, 0, 800, 1200);
    c.fillStyle = '#2040d0';
    c.fillRect(800, 0, 800, 1200);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1] ?? '';
  });
  const bytes = Buffer.from(jpeg, 'base64');
  /** One field of 12 bytes: its value, or where that stands. */
  const field = (tag: number, type: number, count: number, value: number[]) => {
    const b = Buffer.alloc(12);
    b.writeUInt16LE(tag, 0);
    b.writeUInt16LE(type, 2);
    b.writeUInt32LE(count, 4);
    Buffer.from(value).copy(b, 8);
    return b;
  };
  const next = Buffer.alloc(4);
  const tiff = Buffer.concat([
    Buffer.from('II*\0\x08\0\0\0', 'latin1'),
    Buffer.from([2, 0]),
    field(0x0112, 3, 1, [6]), // turn it a quarter to the right
    field(0x8825, 4, 1, [38]), // the place
    next,
    Buffer.from([1, 0]),
    field(0x001d, 2, PLACE.length + 1, [56]),
    next,
    Buffer.from(`${PLACE}\0`, 'latin1'),
  ]);
  const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(exif.length + 2, 2);
  return Buffer.concat([bytes.subarray(0, 2), head, exif, bytes.subarray(2)]);
}

/** What the database has for a word: its photo, looked at, and its recording. */
async function storedWord(page: Page, id: string) {
  const look = async ({ id, PLACE }: { id: string; PLACE: string }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('czytam-z-sowka');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error ?? new Error('open'));
    });
    const read = <T>(store: string) =>
      new Promise<T | undefined>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).get(id);
        request.onsuccess = () => resolve(request.result as T | undefined);
        request.onerror = () => reject(request.error ?? new Error('get'));
      });
    const word = await read<{ picture: { bytes: ArrayBuffer; mimeType: string } }>('personalWords');
    const recording = await read<{ bytes: ArrayBuffer }>('recordings');
    db.close();
    if (word === undefined) return null;
    const { bytes, mimeType } = word.picture;
    const image = new Image();
    image.src = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
    const c = canvas.getContext('2d');
    if (c === null) throw new Error('no canvas');
    c.drawImage(image, 0, 0);
    const colourAt = (y: number) => {
      const [red = 0, , blue = 0] = c.getImageData(canvas.width / 2, y, 1, 1).data;
      return red > blue ? 'red' : 'blue';
    };
    return {
      mimeType,
      size: [canvas.width, canvas.height],
      above: colourAt(20),
      below: colourAt(canvas.height - 20),
      place: new TextDecoder('latin1').decode(bytes).includes(PLACE),
      sound: recording?.bytes.byteLength ?? 0,
    };
  };
  return page.evaluate(look, { id, PLACE });
}

/** Copies a recording of the program: the parent's voice without a microphone. */
async function giveSound(page: Page, id: string): Promise<void> {
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('czytam-z-sowka');
        open.onerror = () => reject(open.error ?? new Error('open'));
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('recordings', 'readwrite');
          const store = tx.objectStore('recordings');
          const request = store.get('ph:m');
          request.onsuccess = () => store.put({ ...(request.result as object), key: id });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error ?? new Error('tx'));
        };
      }),
    id,
  );
  await page.reload();
}

test('a name with a photo: the parent adds and records it, the child builds it', async ({
  page,
  browserName,
}) => {
  test.slow();
  await asInstalled(page);
  await withMicrophone(page);
  // T, O, L, A and the syllables with them
  await seedHistory(page, { sessions: 9, steps: 9, won: 9, reviewed: true });
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Słowa', exact: true }).tap();
  await page.getByRole('button', { name: 'Dodaj słowo' }).tap();
  await page.getByLabel('Słowo', { exact: true }).fill('Tola');
  await expect(page.getByTestId('word-tile')).toHaveText(['TO', 'LA']);
  const photoFile = await cameraPhoto(page);
  expect(photoFile.includes(PLACE)).toBe(true);
  await page.getByTestId('word-photo').setInputFiles({
    name: 'IMG_0001.JPG',
    mimeType: 'image/jpeg',
    buffer: photoFile,
  });
  await page.getByRole('button', { name: 'Zapisz słowo' }).tap();
  const word = page.getByTestId('own-word:my-tola');
  await expect(word).toContainText('Wszystkie litery opanowane');
  await expect(word).toContainText('Nagraj jeszcze: TOLA.');
  // WebKit on Linux (CI) has no MediaRecorder to rely on
  if (browserName === 'chromium' || process.platform === 'darwin') {
    await word.getByRole('button', { name: 'Nagraj' }).tap();
    await expect(word).toContainText('Zapisano.', { timeout: 15_000 });
    await expect(word).not.toContainText('Nagraj jeszcze');
    await page.getByRole('button', { name: 'Wróć' }).tap();
  } else {
    await giveSound(page, 'word:my-tola');
  }
  const stored = await storedWord(page, 'word:my-tola');
  expect(stored).toMatchObject({
    mimeType: 'image/jpeg',
    size: [384, 512],
    above: 'red',
    below: 'blue',
    place: false,
  });
  expect(stored?.sound).toBeGreaterThan(5000);

  await page.getByTestId('play-button').click({ force: true });
  const exercise = page.getByTestId('exercise');
  // the new word of the session comes after the warm-up and the letter learned last
  for (let task = 0; task < 8; task++) {
    await expect(exercise).toBeVisible({ timeout: 20_000 });
    if ((await exercise.getAttribute('data-target')) === 'word:my-tola') break;
    await answerTask(page);
  }
  await expect(exercise).toHaveAttribute('data-target', 'word:my-tola');
  await expect(exercise).toHaveAttribute('data-parts', 'syl:to syl:la');
  const photo = exercise.getByTestId('picture-word:my-tola').locator('img');
  await expect(photo).toHaveJSProperty('naturalWidth', 384);
  expect(await answerTask(page)).toBe('E6_BUILD_WORD');

  // every sound of the word was there
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Nagrania', exact: true }).tap();
  await expect(page.getByTestId('recordings-counter')).toBeVisible();
  await expect(page.getByText(/zabrakło w trakcie/)).toHaveCount(0);
});

test('a copy takes the words to another tablet, with their photos and recordings', async ({
  page,
  browser,
  browserName,
}, info) => {
  test.skip(browserName !== 'chromium', 'an iPad hands the file over in the share sheet');
  await seedHistory(page, { sessions: 3, steps: 3, won: 2, own: [own('ZOSIA')] });
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Kopia zapasowa' }).tap();
  await page.getByRole('button', { name: 'Przygotuj kopię' }).tap();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Udostępnij lub zapisz plik' }).tap();
  const file = info.outputPath('kopia.json');
  await (await downloading).saveAs(file);
  const text = await readFile(file, 'utf8');
  expect(JSON.parse(text)).toMatchObject({ formatVersion: 5 });

  const other = await browser.newContext(info.project.use);
  const tablet = await other.newPage();
  await tablet.goto(page.url());
  await expect(tablet.getByTestId('play-button')).toBeVisible();
  await openParentPanel(tablet);
  await tablet.getByRole('button', { name: 'Kopia zapasowa' }).tap();
  await tablet.getByTestId('import-file').setInputFiles(file);
  await expect(tablet.getByTestId('import-review')).toContainText('dodane słowa: 1');
  await tablet.getByRole('button', { name: 'Zastąp postęp, dołącz nagrania i słowa' }).tap();
  await expect(tablet.getByText('Kopia wczytana.')).toBeVisible();
  await tablet.getByRole('button', { name: 'Słowa', exact: true }).tap();
  const word = tablet.getByTestId('own-word:my-zosia');
  await expect(word).toContainText('ZO·SIA');
  await expect(word).not.toContainText('Nagraj jeszcze');
  await expect(word.getByTestId('photo-word:my-zosia').locator('img')).toHaveJSProperty(
    'naturalWidth',
    384,
  );
  await other.close();
});

test('a browser tab on an iPad adds no words: the app would not get them', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'webkit', 'only an iPad keeps them apart');
  await page.goto('./');
  await expect(page.getByTestId('play-button')).toBeVisible();
  await openParentPanel(page);
  await page.getByRole('button', { name: 'Słowa', exact: true }).tap();
  await expect(page.getByTestId('words-blocked')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dodaj słowo' })).toBeDisabled();
});
