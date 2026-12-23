/**
 * Invariants of one planned task (13.4, G1/G2, G13, G15, G16, §4, §5.1), checked by the session
 * property test. Independent of the planner: it only reads the task, the tasks before it, the
 * session kind and what the child knows.
 */
import {
  SOFT_I,
  asciiSlug,
  decodingViolations,
  sentenceViolations,
  softens,
  toGraphemes,
} from '../../src/content/graphemes';
import { isSyllableId, isWordId } from '../../src/engine/ids';
import type {
  ContentIndex,
  EngineParams,
  ItemId,
  LocalDate,
  ProgressMap,
  SessionKind,
  SessionLength,
  SyllableId,
  Task,
} from '../../src/engine/types';
import { withoutCapital } from '../personalWords.helper';

export interface InvariantContext {
  index: ContentIndex;
  params: EngineParams;
  /** What the child knew before the task (glyphsOf); what the task introduces is added here. */
  knownGlyphs: ReadonlySet<string>;
  /** Tasks planned earlier in the same session, in order. */
  previous: readonly Task[];
  /** Items the engine introduced today before this task. */
  newToday: ReadonlySet<ItemId>;
  /** An extra session only reviews (G16, D5). */
  kind: SessionKind;
  length: SessionLength;
}

/** Items the child chooses from: choice options and E4 question options. */
export function optionItems(task: Task): ItemId[] {
  if ('options' in task) return task.options.map((o) => o.item);
  if (task.exercise === 'E4_BLEND' && task.question !== null) {
    return task.question.options.map((o) => o.item);
  }
  return [];
}

/** Correct position of a choice task or E4 question; null for E1, E6, E9 and demo-only E4. */
export function correctPosition(task: Task): number | null {
  if ('correctIndex' in task) return task.correctIndex;
  if (task.exercise === 'E4_BLEND' && task.question !== null) return task.question.correctIndex;
  return null;
}

/** The spelling taught by the step of a syllable (NI, SOFT_I), as far as the syllable shows it. */
function spellingShownBy(index: ContentIndex, id: SyllableId): string[] {
  const syllable = index.syllables.get(id);
  if (syllable === undefined) return [];
  const { text, step } = syllable;
  return (index.steps.get(step)?.teaches ?? []).filter((spelling) =>
    spelling === SOFT_I ? softens(text) : toGraphemes(text).includes(spelling),
  );
}

/** The small shape of a sign the child knows, once it knows the small letters it is made of. */
function smallShape(progress: ProgressMap, glyph: string): string[] {
  const parts = [...asciiSlug(glyph)];
  return glyph !== SOFT_I && parts.every((x) => progress[`small:${x}`] !== undefined)
    ? [glyph.toLowerCase()]
    : [];
}

/**
 * Graphemes of the introduced letters, capital and small, and the spelling that introduced syllables
 * have shown.
 */
export function glyphsOf(index: ContentIndex, progress: ProgressMap): Set<string> {
  const { letters, smallLetters, syllables } = index.content;
  const capitals = [
    ...letters.filter((l) => progress[l.id] !== undefined).map((l) => l.glyph),
    ...syllables
      .filter((s) => progress[s.id] !== undefined)
      .flatMap((s) => spellingShownBy(index, s.id)),
  ];
  return new Set([
    ...capitals,
    ...capitals.flatMap((glyph) => smallShape(progress, glyph)),
    ...smallLetters.filter((s) => progress[s.id] !== undefined).map((s) => s.glyph),
  ]);
}

/** The E4 that introduces NI or PIE is the first to show what its step teaches. */
export function spellingTaughtBy(index: ContentIndex, task: Task): string[] {
  const id = task.introduces;
  if (id === null || !isSyllableId(id)) return [];
  const spelling = spellingShownBy(index, id);
  return [...spelling, ...spelling.map((text) => text.toLowerCase())];
}

/** Items introduced today by the engine (parent-known letters are never new). */
export function newTodayOf(progress: ProgressMap, today: LocalDate): Set<ItemId> {
  const out = new Set<ItemId>();
  for (const p of Object.values(progress)) {
    if (p !== undefined && p.introducedAt === today && p.introducedBy === 'engine') out.add(p.id);
  }
  return out;
}

const EASY = new Set(['warmup', 'easy', 'ending']);

/** Violations of one planned task; empty when the task is valid. */
export function taskInvariantViolations(task: Task, ctx: InvariantContext): string[] {
  const out: string[] = [];
  const at = `${task.id} ${task.exercise} ${task.target}`;
  const s = ctx.params.session;
  // 13.4 + G1/G2: every displayed text is decodable with the letters introduced so far
  const glyphs = new Set(ctx.knownGlyphs);
  if (task.exercise === 'E1_INTRO_LETTER') {
    glyphs.add(task.glyph);
    if (task.small != null) glyphs.add(task.small);
  }
  for (const spelling of spellingTaughtBy(ctx.index, task)) glyphs.add(spelling);
  const decode = task.exercise === 'E8_READ_SENTENCE' ? sentenceViolations : decodingViolations;
  const { display, problems } = withoutCapital(ctx.index, task, glyphs);
  out.push(...problems.map((problem) => `${problem} ${at}`));
  for (const text of display) {
    for (const v of decode(text, glyphs)) out.push(`13.4 ${at}: "${text}" ${v}`);
  }
  // Z5: one task is written all in capitals or all in small letters; only E1 shows the pair „A a”
  const cases = new Set(display.map((text) => text === text.toUpperCase()));
  if (task.exercise !== 'E1_INTRO_LETTER' && cases.size > 1) {
    out.push(`capitals next to small letters ${at}: ${task.display.join(',')}`);
  }
  // G15: appearances and spacing; the ending task may be one appearance over the cap and needs
  // only 1 task between (decision 37); writing a letter (E9) takes no practice away from it
  const ending = task.source === 'ending';
  const same = ctx.previous.filter((t) => t.target === task.target);
  const read = same.filter((t) => t.source !== 'trace');
  const writes = task.source === 'trace';
  const isNew = ctx.newToday.has(task.target) || task.introduces !== null;
  const max = (isNew ? s.maxAppearancesNew : s.maxAppearances) + (ending ? 1 : 0);
  if (!writes && read.length + 1 > max) {
    out.push(`appearances ${at}: ${read.length + 1} > ${max}`);
  }
  const last = same.at(-1);
  // a new letter is written right after its intro
  const justMet = writes && last !== undefined && last === ctx.previous.at(-1) && last.introduces;
  const gap = ending ? 1 : s.minGap;
  if (last !== undefined && !justMet && task.index - last.index - 1 < gap) {
    out.push(`spacing ${at}`);
  }
  const written = ctx.previous.filter((t) => t.source === 'trace').length;
  // the new letters, and before a late start of them a known one
  const most = ctx.params.tracing.newLetters[ctx.length] + 1;
  if (writes && written >= most) out.push(`too much writing ${at}`);
  if (writes !== (task.exercise === 'E9_TRACE_LETTER')) out.push(`source ${task.source} ${at}`);
  // §4: at most one new item among the options (E0 options are sounds)
  const options = optionItems(task);
  const fresh = options.filter((o) => ctx.newToday.has(o) || o === task.introduces);
  if (task.exercise !== 'E0_FIRST_SOUND_PIC' && fresh.length > 1) {
    out.push(`two new options ${at}: ${options.join(',')}`);
  }
  if (new Set(options).size !== options.length) out.push(`duplicate options ${at}`);
  if (options.length > 0 && !options.includes(task.target)) out.push(`no correct option ${at}`);
  // G13 (decision 33): one correct position in at most maxSamePositionInRow tasks in a row
  const position = correctPosition(task);
  const run = ctx.previous.slice(-s.maxSamePositionInRow);
  if (
    position !== null &&
    run.length === s.maxSamePositionInRow &&
    run.every((t) => correctPosition(t) === position)
  ) {
    out.push(`same correct position ${at}: ${String(run.length + 1)} in a row`);
  }
  // SPEC §5.1: the ending task is the last task of the session
  if (ctx.previous.some((t) => t.source === 'ending')) out.push(`task after the ending task ${at}`);
  // G16 / D5: an extra session only reviews
  const isNewMaterial = task.introduces !== null || /^(new|firstWord)$/.test(task.source);
  if (ctx.kind === 'extra' && isNewMaterial) {
    out.push(`new material in an extra session ${at}`);
  }
  // SPEC §5.1: warm-up, easy and ending tasks are easy
  if (EASY.has(task.source)) {
    if (options.length > ctx.params.options.easy) out.push(`easy task with options ${at}`);
    if (options.some((o) => o !== task.target && ctx.newToday.has(o))) {
      out.push(`easy task with a new option ${at}`);
    }
  }
  // Warm-up, easy, ending and fill tasks practise settled items: none introduced today
  if ((EASY.has(task.source) || task.source === 'fill') && (isNew || task.introduces !== null)) {
    out.push(`${task.source} task for a new item ${at}`);
  }
  // G13: E7 pictures and stems differ
  if (task.exercise === 'E7_READ_MATCH') {
    const words = task.options.map((o) =>
      isWordId(o.item) ? ctx.index.words.get(o.item) : undefined,
    );
    if (new Set(words.map((w) => w?.image)).size !== words.length) out.push(`E7 images ${at}`);
    if (new Set(words.map((w) => w?.stem)).size !== words.length) out.push(`E7 stems ${at}`);
    if (new Set(words.map((w) => w?.own === undefined)).size > 1) {
      out.push(`E7 a photo among drawings ${at}`);
    }
  }
  // E6: the solution rebuilds the word
  if (task.exercise === 'E6_BUILD_WORD') {
    const word = isWordId(task.target) ? ctx.index.words.get(task.target) : undefined;
    const built = task.solution.map((i) => task.tiles[i]?.text ?? '?').join('');
    if (word?.text !== built.toUpperCase()) out.push(`E6 solution ${at}: ${built}`);
  }
  return out;
}
