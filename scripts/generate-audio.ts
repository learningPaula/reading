/**
 * `npm run audio`: generates the MP3s of every phrase, syllable, word and sentence (SPEC §7.3) with
 * Piper and ffmpeg, writes src/audio/bundled-audio.json and a local review page (G20). Runs on the
 * developer's machine only; the app never calls TTS. Flags: --force (regenerate all), --dry-run.
 * Env: PIPER_PYTHON (default .piper.local/venv/bin/python), PIPER_VOICE (default
 * .piper.local/voices/pl_PL-gosia-medium.onnx). Setup: README "Generowanie dźwięków".
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { audioFilePath } from '../src/audio/audioFiles';
import { curriculum } from '../src/content/curriculum';
import { PHRASES } from '../src/content/phrases';
import type { AudioKey } from '../src/content/types';
import { audioJobs, manifestJson, planGeneration, reviewHtml, type Manifest } from './audio/jobs';
import { TTS_OVERRIDES } from './audio/overrides';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const MANIFEST = join(ROOT, 'src/audio/bundled-audio.json');
const REVIEW = join(ROOT, 'audio-review.local/index.html');
const VOICE = 'pl_PL-gosia-medium';

/**
 * Trim silence at both ends (50 ms stay: a quiet H or the end of a Ń is not silence), EBU R128
 * loudness, mono 22.05 kHz MP3 (speech needs no more).
 */
const TRIM = 'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB';
const FFMPEG_FILTER = [TRIM, 'areverse', TRIM, 'areverse', 'loudnorm=I=-16:TP=-1.5:LRA=11'].join(
  ',',
);

function existingAudioPaths(): Set<string> {
  const dir = join(PUBLIC, 'audio');
  if (!existsSync(dir)) return new Set();
  return new Set(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.mp3'))
      .map((e) => relative(PUBLIC, join(e.parentPath, e.name)).split(sep).join('/')),
  );
}

function run(command: string, args: string[], input?: string): string {
  const result = spawnSync(command, args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} failed (${String(result.status)}):\n${result.stderr}`);
  }
  return result.stdout;
}

export function main(args: readonly string[]): void {
  const force = args.includes('--force');
  const dryRun = args.includes('--dry-run');
  const python = process.env.PIPER_PYTHON ?? join(ROOT, '.piper.local/venv/bin/python');
  const voice = process.env.PIPER_VOICE ?? join(ROOT, `.piper.local/voices/${VOICE}.onnx`);

  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
  const jobs = audioJobs(curriculum, PHRASES, TTS_OVERRIDES);
  const plan = planGeneration(jobs, manifest, existingAudioPaths(), force);
  console.log(
    `${String(jobs.length)} files: ${String(plan.generate.length)} to generate, ${String(plan.keep.length)} up to date, ${String(plan.remove.length)} to remove.`,
  );
  if (dryRun) return;

  const files: Manifest['files'] = {};
  for (const job of plan.keep) {
    const entry = manifest.files[job.key];
    if (entry) files[job.key] = entry;
  }
  for (const key of plan.remove) {
    const path = audioFilePath(key as AudioKey);
    if (path !== null) rmSync(join(PUBLIC, path), { force: true });
  }

  if (plan.generate.length > 0) {
    if (!existsSync(python) || !existsSync(voice)) {
      throw new Error(
        `Piper not found (PIPER_PYTHON=${python}, PIPER_VOICE=${voice}). See README, "Generowanie dźwięków".`,
      );
    }
    run('ffmpeg', ['-hide_banner', '-version']);
    const work = mkdtempSync(join(tmpdir(), 'czytanie-audio-'));
    try {
      const wavs = plan.generate.map((_, i) => join(work, `${String(i)}.wav`));
      const input = plan.generate
        .map(({ text, steady, slower }, i) =>
          JSON.stringify({ text, wav: wavs[i], steady, slower }),
        )
        .join('\n');
      const output = run(python, [join(ROOT, 'scripts/audio/piper_batch.py'), voice], input)
        .trim()
        .split('\n');
      plan.generate.forEach((job, i) => {
        const line = output[i];
        const wav = wavs[i];
        if (line === undefined || wav === undefined) throw new Error(`No output for ${job.key}`);
        const { phonemes } = JSON.parse(line) as { phonemes: string };
        const target = join(PUBLIC, job.path);
        mkdirSync(dirname(target), { recursive: true });
        run('ffmpeg', [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          wav,
          '-af',
          FFMPEG_FILTER,
          '-ar',
          '22050',
          '-ac',
          '1',
          '-c:a',
          'libmp3lame',
          '-b:a',
          '48k',
          '-map_metadata',
          '-1',
          target,
        ]);
        files[job.key] = { text: job.text, phonemes };
        console.log(`  ${job.key}  "${job.text}"  ${phonemes}`);
      });
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  const next: Manifest = { voice: VOICE, files };
  writeFileSync(MANIFEST, manifestJson(next));
  mkdirSync(dirname(REVIEW), { recursive: true });
  writeFileSync(REVIEW, reviewHtml(next, '../public/'));
  console.log(`Manifest: ${relative(ROOT, MANIFEST)}. Review page: ${relative(ROOT, REVIEW)}`);
}
