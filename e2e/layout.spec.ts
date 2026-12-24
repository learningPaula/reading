import { expect, test, type Page } from '@playwright/test';
import { curriculum } from '../src/content/curriculum';
import { inSentenceCase, inSmall } from '../src/content/graphemes';
import { indexContent } from '../src/content/index';
import { lettersEm, widthEm } from '../src/screens/session/fit';
import { own } from '../tests/personalWords.helper';
import { inkProblems } from './helpers';
import { openTask, type SeededTask } from './seed';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** SPEC §9: iPad 1024x768 and 1180x820, Android 1280x800; then two lower ones. */
const TABLETS = [
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
  { width: 1280, height: 800 },
  // iPad mini, with its status bar and home indicator
  { width: 1133, height: 744, insets: { top: 24, bottom: 20 } },
  // Galaxy Tab S
  { width: 1138, height: 712 },
];

/** Everything that breaks SPEC §9 on the screen now, as readable messages. */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const round = (n: number) => Math.round(n * 10) / 10;
    const name = (el: Element) =>
      `${el.getAttribute('data-testid') ?? el.tagName} "${el.textContent ?? ''}"`;
    const touch = [
      ...document.querySelectorAll(
        '[data-testid^="option-"], [data-testid^="tile-"], [data-testid="hint-button"], [data-testid="blend-arrow"]',
      ),
    ];
    const boxes = [
      ...touch,
      ...document.querySelectorAll('[data-testid^="slot-"], [data-testid="trace-card"]'),
    ];
    const repeat = document.querySelector('[data-testid="repeat-prompt"]');
    const lock = document.querySelector('[data-testid="parent-lock"]');
    const dots = document.querySelector('[data-testid="session-progress"]');
    if (!repeat || !dots || !lock) return ['no session screen'];
    const gap = (a: DOMRect, b: DOMRect) =>
      Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);

    for (const el of boxes) {
      const r = el.getBoundingClientRect();
      if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) {
        problems.push(`${name(el)} leaves the screen`);
      }
      if (r.top < dots.getBoundingClientRect().bottom) problems.push(`${name(el)} over the dots`);
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      if ((el.textContent ?? '') !== '' && (text.left < r.left || text.right > r.right)) {
        problems.push(`${name(el)}: text ${round(text.width)} px in ${round(r.width)} px`);
      }
      const free = gap(r, repeat.getBoundingClientRect());
      if (free < 24) problems.push(`${name(el)}: ${round(free)} px from 🔊`);
      if (gap(r, lock.getBoundingClientRect()) < 24) problems.push(`${name(el)} next to the lock`);
    }
    // a picture stays on its own tile, and one above the tiles beside them
    for (const img of document.querySelectorAll('[data-testid="exercise"] img')) {
      const r = img.getBoundingClientRect();
      for (const el of boxes) {
        const box = el.getBoundingClientRect();
        const sides = [
          r.left - box.left,
          r.top - box.top,
          box.right - r.right,
          box.bottom - r.bottom,
        ];
        if (el.contains(img) ? Math.min(...sides) < 8 : gap(r, box) < 0) {
          const size = `${String(round(r.width))}x${String(round(r.height))}`;
          problems.push(`a picture of ${size} px does not fit ${name(el)}`);
        }
      }
    }
    // SPEC §9: single letters of at least 120 px (Andika's capitals are 0.713 em high). Next to a
    // syllable a letter is smaller: all tiles of a task are equal. Small letters have the size of
    // the capitals (Z5): their height is what tells "o" from "O".
    const texts = [...document.querySelectorAll('[data-testid="exercise"] *')].filter(
      (el) => el.children.length === 0 && (el.textContent ?? '') !== '',
    );
    if (texts.every((el) => el.textContent?.length === 1)) {
      for (const el of texts) {
        const height = parseFloat(getComputedStyle(el).fontSize) * 0.713;
        if (height < 120)
          problems.push(`${el.textContent ?? ''}: ${String(round(height))} px high`);
      }
    }
    for (const [i, a] of touch.entries()) {
      const r = a.getBoundingClientRect();
      if (r.width < 96 || r.height < 96) {
        problems.push(`${name(a)}: ${round(r.width)}x${round(r.height)} px`);
      }
      for (const b of touch.slice(i + 1)) {
        const free = gap(r, b.getBoundingClientRect());
        if (free < 23.9) problems.push(`${name(a)} – ${name(b)}: ${round(free)} px`);
      }
    }
    const mascot = document.querySelector('[data-testid="session-mascot"]');
    if (mascot) {
      const m = mascot.getBoundingClientRect();
      for (const el of boxes) {
        if (gap(el.getBoundingClientRect(), m) < 0) problems.push(`${name(el)} under the mascot`);
      }
    }
    if (document.documentElement.scrollHeight > innerHeight) problems.push('the page scrolls');
    return problems;
  });
}

type Case = SeededTask & { name: string };

const CAPITALS: readonly Case[] = [
  {
    name: 'four letters under a picture',
    exercise: 'E3_FIRST_LETTER',
    target: 'letter:m',
    options: ['letter:w', 'letter:m', 'letter:n', 'letter:h'],
  },
  {
    name: 'the widest open syllables',
    exercise: 'E5_FIND_SYLLABLE',
    target: 'syl:wo',
    options: ['syl:wo', 'syl:wa', 'syl:mo', 'syl:my'],
  },
  {
    name: 'the widest closed syllables',
    exercise: 'E5_FIND_SYLLABLE',
    target: 'syl:dom',
    options: ['syl:dom', 'syl:wer', 'syl:nan', 'syl:kot'],
  },
  { name: 'a word of two syllables', exercise: 'E6_BUILD_WORD', target: 'word:lody' },
  { name: 'a word with a closed syllable', exercise: 'E6_BUILD_WORD', target: 'word:banan' },
  { name: 'the most tiles', exercise: 'E6_BUILD_WORD', target: 'word:awokado' },
  { name: 'reading a long word', exercise: 'E7_READ_MATCH', target: 'word:lokomotywa' },
  { name: 'joining two letters', exercise: 'E4_BLEND', target: 'syl:wo' },
  { name: 'joining a syllable and a letter', exercise: 'E4_BLEND', target: 'syl:dom' },
  {
    name: 'digraphs',
    exercise: 'E3_FIRST_LETTER',
    target: 'letter:sz',
    options: ['letter:dż', 'letter:sz', 'letter:m', 'letter:cz'],
  },
  {
    name: 'syllables of four letters',
    exercise: 'E5_FIND_SYLLABLE',
    target: 'syl:dźwi',
    options: ['syl:dźwi', 'syl:mysz', 'syl:dzie', 'syl:dzia'],
  },
  { name: 'joining two consonants', exercise: 'E4_BLEND', target: 'syl:dźwi' },
  { name: 'a syllable and one letter', exercise: 'E6_BUILD_WORD', target: 'word:snieg' },
  { name: 'the longest tile', exercise: 'E6_BUILD_WORD', target: 'word:niedzwiedz' },
  { name: 'four long tiles', exercise: 'E6_BUILD_WORD', target: 'word:nozyczki' },
  { name: 'reading the longest word', exercise: 'E7_READ_MATCH', target: 'word:rzodkiewka' },
  {
    name: 'the longest sentence',
    exercise: 'E8_READ_SENTENCE',
    target: 'sent:dziecko_jedzie_pociagiem',
  },
  {
    name: 'a sentence of four words',
    exercise: 'E8_READ_SENTENCE',
    target: 'sent:malpa_siedzi_na_drzewie',
  },
  { name: 'a sentence with plurals', exercise: 'E8_READ_SENTENCE', target: 'sent:kon_wozi_misie' },
  { name: 'a sentence with one picture', exercise: 'E8_READ_SENTENCE', target: 'sent:to_jest_kot' },
  { name: 'writing the widest letter', exercise: 'E9_TRACE_LETTER', target: 'letter:w' },
  { name: 'writing a letter with a tail', exercise: 'E9_TRACE_LETTER', target: 'letter:ą' },
];

/** The child knows the small letters too (Z5). */
const SMALL: readonly Case[] = [
  { name: 'a small letter next to its capital', exercise: 'E1_INTRO_LETTER', target: 'small:g' },
  { name: 'a new digraph in both cases', exercise: 'E1_INTRO_LETTER', target: 'letter:dż' },
  {
    name: 'small letters below the line',
    exercise: 'E2_FIND_LETTER',
    target: 'small:p',
    options: ['small:p', 'small:y', 'small:j', 'small:g'],
  },
  {
    name: 'high and wide small letters',
    exercise: 'E3_FIRST_LETTER',
    target: 'small:m',
    options: ['small:m', 'small:l', 'small:b', 'small:w'],
  },
  { name: 'joining small letters', exercise: 'E4_BLEND', target: 'syl:gó' },
  {
    name: 'small syllables',
    exercise: 'E5_FIND_SYLLABLE',
    target: 'syl:dźwi',
    options: ['syl:dźwi', 'syl:mysz', 'syl:dzie', 'syl:dzia'],
  },
  { name: 'building a word of small letters', exercise: 'E6_BUILD_WORD', target: 'word:pajak' },
  { name: 'reading a word of small letters', exercise: 'E7_READ_MATCH', target: 'word:jezyk' },
  {
    name: 'the longest sentence in small letters',
    exercise: 'E8_READ_SENTENCE',
    target: 'sent:dziecko_jedzie_pociagiem',
  },
  {
    name: 'a sentence with letters below the line',
    exercise: 'E8_READ_SENTENCE',
    target: 'sent:kot_je_rybe',
  },
  {
    name: 'a sentence that begins with a stroke',
    exercise: 'E8_READ_SENTENCE',
    target: 'sent:swinia_je_wisnie',
  },
  { name: 'writing a low letter', exercise: 'E9_TRACE_LETTER', target: 'small:a' },
  { name: 'writing below the line', exercise: 'E9_TRACE_LETTER', target: 'small:j' },
];

/** Words of the parent, some as wide as the form allows. */
const FAMILY = [
  own('WMAWMAWMAWMA', { parts: ['WMA', 'WMA', 'WMA', 'WMA'] }),
  own('SZMARAGDOWA', { parts: ['SZMARAG', 'DOWA'] }),
  ...['MAKSYMILIAN', 'GRAŻYNA', 'ŚWIĘTOJAŃSKI', 'JAGÓDKA'].map((text) => own(text)),
];
const OWN: readonly Case[] = [
  {
    name: 'the widest tiles of a parent',
    exercise: 'E6_BUILD_WORD',
    target: 'word:my-wmawmawmawma',
  },
  {
    name: 'the longest tile of a parent',
    exercise: 'E6_BUILD_WORD',
    target: 'word:my-szmaragdowa',
  },
  {
    name: 'the longest word of a parent',
    exercise: 'E7_READ_MATCH',
    target: 'word:my-wmawmawmawma',
  },
  {
    name: 'a photo and four letters',
    exercise: 'E3_FIRST_LETTER',
    target: 'letter:m',
    cue: 'word:my-maksymilian',
    options: ['letter:w', 'letter:m', 'letter:n', 'letter:h'],
  },
];
const OWN_SMALL: readonly Case[] = [
  { name: 'building a name', exercise: 'E6_BUILD_WORD', target: 'word:my-jagódka' },
  {
    name: 'building a name with a stroke',
    exercise: 'E6_BUILD_WORD',
    target: 'word:my-świętojański',
  },
  { name: 'reading a name', exercise: 'E7_READ_MATCH', target: 'word:my-grażyna' },
  {
    name: 'reading a name with a stroke',
    exercise: 'E7_READ_MATCH',
    target: 'word:my-świętojański',
  },
];

for (const { name, ...seeded } of [
  ...CAPITALS,
  ...SMALL.map((task) => ({ ...task, small: true })),
  ...OWN.map((task) => ({ ...task, own: FAMILY })),
  ...OWN_SMALL.map((task) => ({ ...task, own: FAMILY, small: true })),
]) {
  test(`fits every tablet: ${name}`, async ({ page, browserName }) => {
    // a full-screen window cannot be resized
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new Error('off in this test'));
    });
    await openTask(page, seeded);
    // the bars of the system can be emulated only in Chromium
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    for (const { width, height, insets = {} } of TABLETS) {
      await cdp?.send('Emulation.setSafeAreaInsetsOverride', { insets });
      await page.setViewportSize({ width, height });
      const label = `${String(width)}x${String(height)}`;
      // the letter to write is drawn in units of its own: strokes.spec.ts
      const cramped =
        seeded.exercise === 'E9_TRACE_LETTER'
          ? []
          : await inkProblems(page, '[data-testid="exercise"]', 8);
      expect.soft([...(await layoutProblems(page)), ...cramped], label).toEqual([]);
    }
  });
}

/** Widths of texts in bold Andika, in em. */
async function widthsOf(page: Page, texts: readonly string[]): Promise<number[]> {
  await page.goto('./');
  return page.evaluate(async (all) => {
    const canvas = document.createElement('canvas').getContext('2d');
    if (canvas === null) throw new Error('no canvas');
    await document.fonts.load('700 100px Andika', 'AĄ');
    canvas.font = '700 100px Andika';
    return all.map((text) => canvas.measureText(text).width / 100);
  }, texts);
}

/** Texts for which there is not enough room, or more than `spare` em too much for a letter. */
async function misjudged(page: Page, texts: readonly string[], spare: number): Promise<string[]> {
  const measured = await widthsOf(page, texts);
  return texts.filter((text, i) => {
    const [room, needed] = [lettersEm(text), measured[i] ?? 99];
    return room < needed || room > needed + text.length * spare;
  });
}

test('a sentence has room on its line, and is not much smaller than it could be', async ({
  page,
}) => {
  const texts = curriculum.sentences.flatMap(({ text }) => [text, inSentenceCase(text)]);
  const letters = texts.map((text) => text.replaceAll(' ', ''));
  expect(await misjudged(page, letters, 0.02)).toEqual([]);
});

test('the widths of the letters hold for every syllable a parent can write', async ({ page }) => {
  const capitals = [...'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ'];
  const all = [...capitals, ...capitals.map((letter) => letter.toLowerCase())];
  const pairs = all.flatMap((a) => all.map((b) => a + b));
  // ff is one sign, narrower than two of them
  expect(await misjudged(page, [...all, ...pairs], 0.05)).toEqual([]);
});

test('the table of widths (fit.ts) has room for every tile of the program', async ({ page }) => {
  const index = indexContent(curriculum);
  const capitals = [
    ...curriculum.letters.map((letter) => letter.glyph),
    ...[...index.tiles.values()].map((tile) => tile.text),
  ];
  const texts = [...capitals, ...capitals.map(inSmall)];
  const measured = await widthsOf(page, texts);
  const wide = texts.filter((text, i) => (measured[i] ?? 9) > widthEm(text) + 0.005);
  expect(wide).toEqual([]);
});
