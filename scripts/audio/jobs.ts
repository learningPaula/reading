/**
 * Pure planning for `npm run audio` (no Node APIs here, so Vitest runs it like app code).
 * Generated: every phrase, every syllable (the loose ones inside words too), every word of the
 * content, every sentence and the forms that stand only in sentences (RYBĘ, JEST). Never phonemes: a
 * single sound always comes from the parent's recording (CLAUDE.md, G19).
 */
import { audioFilePath } from '../../src/audio/audioFiles';
import { inSentenceCase } from '../../src/content/graphemes';
import { indexContent } from '../../src/content/index';
import { phraseTextViolations } from '../../src/content/phrases';
import type { AudioKey, Content, PhraseKey } from '../../src/content/types';

export interface AudioJob {
  key: AudioKey;
  /** Exactly what TTS reads. */
  text: string;
  /** Relative to public/, e.g. `audio/syllables/ma.mp3`. */
  path: string;
  /** What the child learns to read is said evenly, always the same. Phrases are livelier. */
  steady: boolean;
  /** So many times slower than the voice speaks by itself. */
  slower: number;
}

export interface ManifestEntry {
  text: string;
  phonemes: string;
}

export interface Manifest {
  voice: string;
  files: Record<string, ManifestEntry>;
}

/**
 * Lowercase NFC: TTS may read an all-uppercase word as an abbreviation. The full stop lets the
 * voice finish: without it the last vowel is cut off.
 */
export function ttsText(displayed: string): string {
  return `${displayed.normalize('NFC').toLocaleLowerCase('pl-PL')}.`;
}

/**
 * In a sentence said slower the words run together less, and its forms (GRA, KAWĘ) are clearer on
 * their own (measured with a speech recogniser).
 */
const SENTENCE_SLOWER = 1.2;

function job(key: AudioKey, text: string): AudioJob {
  const path = audioFilePath(key);
  if (path === null) throw new Error(`No file path for ${key}`);
  const slower = /^(?:sent|form):/.test(key) ? SENTENCE_SLOWER : 1;
  return { key, text, path, steady: !key.startsWith('phr:'), slower };
}

/**
 * Phrases, syllables, words, then the forms and the sentences themselves. Throws on a G19 violation or
 * an unknown override key.
 */
export function audioJobs(
  content: Content,
  phrases: Readonly<Record<PhraseKey, string>>,
  overrides: Readonly<Partial<Record<AudioKey, string>>>,
): AudioJob[] {
  const problems: string[] = [];
  for (const [key, text] of Object.entries(phrases)) {
    const violations = phraseTextViolations(text);
    if (violations.length > 0) problems.push(`${key} "${text}": ${violations.join(', ')}`);
  }
  if (problems.length > 0) throw new Error(`Phrases break the G19 rule:\n${problems.join('\n')}`);

  const { syllableAudio } = indexContent(content);
  const forms = new Map(
    content.sentences
      .flatMap(({ words }) => words)
      .filter(({ audio }) => audio.startsWith('form:'))
      .map(({ audio, text }) => [audio, text]),
  );
  const jobs: AudioJob[] = [
    ...Object.entries(phrases).map(([key, text]) => job(key as PhraseKey, text)),
    // syllables that sound the same share one file (GÓ is heard as GU)
    ...[...content.syllables, ...content.looseSyllables]
      .filter((s) => syllableAudio.get(s.id) === s.id)
      .map((s) => job(s.id, ttsText(s.text))),
    ...content.words.map((w) => job(w.id, ttsText(w.text))),
    // with a "!" more of them are understood
    ...[...forms].map(([key, text]) => job(key, ttsText(text).replace('.', '!'))),
    ...content.sentences.map((s) => job(s.id, inSentenceCase(s.text))),
  ];
  const keys = new Set<string>(jobs.map((j) => j.key));
  const unknown = Object.keys(overrides).filter((key) => !keys.has(key));
  if (unknown.length > 0) throw new Error(`Overrides for unknown keys: ${unknown.join(', ')}`);
  return jobs.map((j) => ({ ...j, text: overrides[j.key] ?? j.text }));
}

export interface GenerationPlan {
  generate: AudioJob[];
  keep: AudioJob[];
  /** Manifest keys without a job any more: their files are deleted. */
  remove: string[];
}

/** A file is (re)generated when it is missing, its text changed, or `force` is set. */
export function planGeneration(
  jobs: readonly AudioJob[],
  manifest: Manifest,
  existingPaths: ReadonlySet<string>,
  force: boolean,
): GenerationPlan {
  const generate: AudioJob[] = [];
  const keep: AudioJob[] = [];
  for (const j of jobs) {
    const entry = manifest.files[j.key];
    const fresh = !force && entry?.text === j.text && existingPaths.has(j.path);
    (fresh ? keep : generate).push(j);
  }
  const wanted = new Set<string>(jobs.map((j) => j.key));
  const remove = Object.keys(manifest.files).filter((key) => !wanted.has(key));
  return { generate, keep, remove };
}

/** The manifest as committed: keys sorted, 2-space JSON (what Prettier writes), final newline. */
export function manifestJson(manifest: Manifest): string {
  const files = Object.fromEntries(
    Object.keys(manifest.files)
      .sort()
      .map((key) => [key, manifest.files[key]]),
  );
  return `${JSON.stringify({ voice: manifest.voice, files }, null, 2)}\n`;
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  );

/**
 * A local page to listen to every generated file once (G20). `publicPrefix` is the path from the
 * page to public/, e.g. `../public/`.
 */
export function reviewHtml(manifest: Manifest, publicPrefix: string): string {
  const rows = Object.keys(manifest.files)
    .sort()
    .map((key) => {
      const entry = manifest.files[key];
      const path = audioFilePath(key as AudioKey);
      if (entry === undefined || path === null) return '';
      return `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(entry.text)}</td><td>${escapeHtml(entry.phonemes)}</td><td><audio controls preload="none" src="${escapeHtml(publicPrefix + path)}"></audio></td></tr>`;
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="pl">
<head><meta charset="utf-8"><title>Odsłuch plików audio (${escapeHtml(manifest.voice)})</title>
<style>body{font-family:system-ui,sans-serif;margin:24px}td{padding:4px 12px;border-bottom:1px solid #ddd}</style>
</head>
<body>
<h1>Odsłuch plików audio</h1>
<p>Głos: ${escapeHtml(manifest.voice)}. Źle wymówiony plik popraw w scripts/audio/overrides.ts i uruchom ponownie <code>npm run audio</code>.</p>
<table>
<thead><tr><th>Klucz</th><th>Tekst</th><th>Fonemy</th><th>Odsłuch</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
</body>
</html>
`;
}
