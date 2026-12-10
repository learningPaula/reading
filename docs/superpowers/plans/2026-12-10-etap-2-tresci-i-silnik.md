# Etap 2 – Treści i silnik: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Content, learning engine and storage of "Czytam z Sówką" (SPEC.md §11 "Etap 2"): the MVP curriculum of levels 0–5 with grapheme-based decodability tests, the pure session engine (G5 Leitner day ledger, the D5 unlock gate and brake, sessions, distractors, prompts as audio keys) with unit tests on a fixed RNG and date, IndexedDB storage with migrations, and a seeded 30-day simulation of a child that runs in `npm test` and checks the UWAGI criterion "Etap 2, symulacja 30 dni".

**Architecture:** Three layers, imported in one direction only:
- `src/content`: plain data and pure functions with no runtime dependency (types, content index, G1–G3 grapheme rules, the curriculum, the spoken phrase texts).
- `src/engine`: pure functions of the content, ONE `EngineParams` object, the injected day (`YYYY-MM-DD`), time (epoch ms), seeded RNG and audio availability. The session is a JSON-serializable state machine (`startSession` → `nextTask` → `answerTask` → … → `sessionRecordOf`) that the app can store after every answer and resume after a reload or an app update.
- `src/storage`: the only code that touches IndexedDB (through `idb`). The engine gets a snapshot and returns changes; `commit()` writes them in one transaction. An in-memory repository with the same behaviour drives the 30-day simulation and the React tests.

The app itself only gains a "Baza danych" row in the temporary parent panel; the child sees no exercise yet (Etap 4–5). Nothing in the app imports `src/engine` at runtime yet, so the engine is not in the bundle.

**Tech Stack (versions verified on 2026-12-10 and pinned exactly):** the Etap 1 stack is unchanged: React 19.3.1, Vite 8.4.2, TypeScript 6.0.3 (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly`), Vitest 5.1.2 with jsdom 31.0.1, Playwright 1.65.2 (projects `android-tablet` = Chromium, `ipad` = WebKit), ESLint 10.16.0 with typescript-eslint 8.75.0 (type-checked), Prettier 3.10.2, Node 24.18.0, npm 11.16.0. New in this plan:
- `idb` 8.0.4 (ISC), the only new runtime dependency;
- devDependencies `fake-indexeddb` 6.2.9 (Apache-2.0), `fast-check` 4.11.0 (MIT; brings `pure-rand` 8.4.2) and `openmoji` 17.0.0 (CC-BY-SA-4.0; its data is read only by tests in this stage).

---

## Verified facts this plan relies on (2026-12-10 — do not "fix" these back)

Sources: research R1 (content), R2 (storage), R3 (engine), the task-by-task replay each part's writer ran in a copy of the worktree, and the replays of this whole plan described below.

**Replay of this whole plan.**
- The code blocks of Tasks 1–35 were extracted in order with a script (a later version of a file replaces the earlier one) into a fresh clone of `bf4231d`, the in-place edits of Tasks 31, 33 and 35 were applied as written, and `package.json`/`package-lock.json` came from running Task 1's `npm install` commands.
- After Part A (Tasks 1–5): `npm run lint` exit 0, `npm run typecheck` exit 0, `Test Files  22 passed (22)`, `Tests  218 passed (218)`.
- After Part B (Tasks 7–25): lint and typecheck exit 0, `Test Files  42 passed (42)`, `Tests  530 passed (530)`.
- After Part C (Tasks 26–35): lint and typecheck exit 0, `Test Files  51 passed (51)`, `Tests  598 passed (598)` in `66.57s`; `npm run check:size` → `298.3 KB  total gzip, whole package without audio (limit 500 KB)`; `npm run test:e2e` → `24 passed` and `2 skipped` (26 tests).
- These are the numbers of the last replay, run after the plan review on 2026-12-10; its e2e run passed at the first attempt. The last replay before the review fixes gave 217, 510 and 575 tests and passed e2e in its second run. In its first run two `[android-tablet]` tests (`e2e/network.spec.ts`, `e2e/offline.spec.ts`) hit Playwright's 30 s test timeout; in a run on the Etap 1 base (`bf4231d`) the same two tests took 18.7 s and 18.6 s, so they are sensitive to machine load (Task 36, Step 2). Later, while other processes kept the machine at a load average of 300–470, a run with the default 6 workers had 6 such timeouts, and `npx playwright test --workers=2` passed: `24 passed`, `2 skipped`.
- `npm run simulate` with this plan's engine and curriculum (`Tests  5 passed (5)` in `65.08s`):

```
p=0.85 normal: vowels+M+L started in 100/100 runs; L started in 100 runs, median day 15; steps started by day 30: median 11; violations: 0
p=0.85 short: vowels+M+L started in 97/100 runs; L started in 97 runs, median day 21; steps started by day 30: median 9; violations: 0
p=0.6 normal: vowels+M+L started in 0/100 runs; L started in 0 runs, median day -; steps started by day 30: median 4; violations: 0
p=0.6 short: vowels+M+L started in 0/100 runs; L started in 0 runs, median day -; steps started by day 30: median 4; violations: 0
p=0.6 normal, gate 60%: vowels+M+L started in 14/100 runs; L started in 14 runs, median day 24; steps started by day 30: median 7; violations: 0
```

- The per-task red and green steps were replayed by each part's writer: Part A on `bf4231d`; Part B on a copy with Part A's content files; Part C on a copy with Part A's content files and the R3 prototype engine standing in for Part B's functions. Part B's writer then ran Part C's tests against Part B's engine: they passed once the child model no longer called `rng.int(0)` (fixed in Task 32). The stage replay above ran the final state of each part, not every red step.
- Before the review fixes, Part C (Tasks 26–35) was replayed once more, task by task, on top of Tasks 1–25: every red run failed with the messages the plan quotes, every green run passed, and the final `npx vitest run` gave `Test Files  51 passed (51)`, `Tests  575 passed (575)`. The red e2e run of Task 31 (Step 2) was not part of that replay; the stage replay above ran the full e2e suite at the end.
- After the review fixes, the 14 tasks whose files changed (2, 4, 7, 10, 16, 17, 18, 20, 22, 23, 24, 25, 32 and 33) were replayed task by task in one fresh clone of `bf4231d`, with every other task applied in order: each red run failed with the `Cannot find module …` error and `Tests  no tests` the plan quotes, each green run gave the count the plan quotes, and `npx tsc -b` and `npm run lint` exited 0 after each of them. Task 18 gained one more test after that replay (the E4 option count); replayed again the same way, its red run failed with the quoted error and its green run gave `Tests  37 passed (37)`.

**Baseline** (`bf4231d`, before Task 1): `npm test` → `Test Files  17 passed (17)`, `Tests  106 passed (106)`; lint and typecheck clean; `npm run check:size` → `295.4 KB  total gzip, whole package without audio (limit 500 KB)`.

**Libraries** (R2, re-checked by Part A):
- `vite-plugin-pwa` → `workbox-build` → `workbox-background-sync` and `workbox-expiration` keep their own nested `idb@7.1.1` (`npm ls idb`). That is expected.
- None of the four new packages has an install script. Do not use the fast-check 5.0.0 beta; `@fast-check/vitest` is not needed.
- `openmoji` is CommonJS without an `exports` field: `import openmojiJson from 'openmoji/data/openmoji.json'` works, the file has 4495 entries and TypeScript types it as `any[]` (tests cast it once to a small local interface). **Never import `openmoji` from `src/`**: it would end up in the bundle.
- An `async` idb `upgrade` callback fails ESLint (`@typescript-eslint/no-misused-promises`), so `upgrade` stays synchronous.

**IndexedDB on real engines** (R2 spike, Playwright 1.65.2 on Chromium 159 and WebKit 27.2, throw-away and persistent profiles):
- WebKit's throw-away profile rejects every stored Blob (`UnknownError: Error preparing Blob/File data…`), and in Vitest's jsdom a stored Blob comes back as `{}`. So recordings are stored as `{ bytes: ArrayBuffer, mimeType, … }`, never as a Blob (also WebKit 235687, UWAGI G16).
- A `put()` that throws synchronously (`DataError`) does not abort the transaction: earlier writes of the same transaction are still saved. `commit()` therefore aborts and rethrows.
- A migration step that awaits anything but the transaction's own requests (for example a timer) lets the database reach the new version while that step's data change is lost. `openAppDb` refuses such a connection, and every later open reports `StorageIncompleteError` because the stored schema version no longer matches the database version.
- In tests, classify IndexedDB errors by `error.name`, never with `instanceof` (jsdom has its own `ArrayBuffer`, `Blob` and `DOMException`).

**Content** (R1, Part A):
- 23 letters on the SPEC §6 levels, 5 E0 phonemes, 103 syllables (88 open, 15 closed, no consonant clusters), 25 steps, 72 reading words and 28 cue-only words, 87 distinct OpenMoji pictures. All 100 words are E3 cue candidates of their first letter (`e3CueWords`); 11 reading words are also an E1 key word or an E0 cue word (OKO, SOWA, KURA, BALON, DOM, FOKA, KOT, LIS, NOS, PAPUGA, SOK).
- The four content modules bundle to 4,567 B gzip (rolldown 1.4.0, measured outside the app build). The 87 colour SVGs would add 85,871 B gzip; they are not copied in this stage.
- G4 holds on this data: E5 and E6 can start on level 2, E7 on level 2b.

**Engine** (R3, Part B):
- 81 single-rule mutations of the engine source (G5 once-a-day rise, the gate's 2 days, the brake, the weak day, G12, G13, G15, G27, M4, late start, time limit, resume checks, …) were each caught by a unit test.
- At p = 0.85 the median child starts 11 of the 25 steps by day 30 in normal sessions and 9 in short ones (the simulation Part B's writer ran on this engine with its own child model, 100 runs per row; Task 33's simulation gives the same medians). Level 5 is not reached in 30 days.
- A failing Vitest `toEqual([])` prints every element of the received array, so the content and simulation checks collect all violations and compare the list with `[]`.

## Owner decisions adopted as defaults (easy to change)

The owner did not answer UWAGI decisions 4 and 5, so these defaults are adopted. Every number lives in ONE place: `DEFAULT_ENGINE_PARAMS` in `src/engine/params.ts` (Task 7), checked by `paramsProblems` and by the 30-day simulation (Task 33).

| Decision | Default in this plan | Where to change it |
|---|---|---|
| D4 letter case | Uppercase only. No letter-case setting: `Settings` has no `letterCase`. Ids name the letter, not its shape (`letter:m`, `syl:ma`), so per-glyph items (G12, e.g. `glyph:b`) can be added later as a new item kind without renaming stored ids. | content rows; a new `ItemKind` (additive) |
| D5 step | A consonant with its family of open syllables is ONE program step. 25 steps: 6 vowels (A U I O E Y), 17 consonants, 2 closed-syllable groups on level 5. | `STEPS` rows in `src/content/curriculum.ts` |
| D5 pace | At most 1 new step per session and per day; continuing a started family counts as that day's new material. The first session of a consonant step introduces the letter and 3 syllables (short session: 2), each later session 3 more (short: 2), a closed-syllable step 2 per session. | `pacing.maxNewStepsPerDay` = 1, `pacing.familyFirstSession`, `pacing.familyLaterSession`, `pacing.closedPerSession` |
| D5 unlock | The next step unlocks only when EVERY introduced letter and syllable of the current level has ≥ 80% correct among its last 5 first attempts (at least 5 first attempts) AND correct answers on ≥ 2 different days. "Correct" = right at the first attempt, without a hint. | `unlock.window` = 5, `unlock.minFirstAttempts` = 5, `unlock.minAccuracy` = 0.8, `unlock.minCorrectDays` = 2 |
| D5 brake | No new material while more than 2 introduced letters or syllables (any level, at least one graded answer each) are in box 0. UWAGI G6 counts every introduced item, words too: words and never-answered items are left out (R3; decision 35, open question 5). | `brake.maxBox0Items` = 2, `brake.kinds` = letter, syllable |
| D5 extra session | The session the parent unlocks (`extraSessionDate` = today, G16) is reviews only: no new step, no first words, E0 only for phonemes already met. | `decideNewMaterial` (Task 15), `candidates.ts` (Task 23) |
| G6 weak day | No new material when at least 5 graded answers (E0 not counted) came before the checkpoint and fewer than 60% of them were correct. The checkpoint comes after the 3 warm-up tasks and at most 2 reviews. | `weakDay` = `{ reviewsBeforeCheckpoint: 2, minAnswers: 5, minAccuracy: 0.6 }`, `session.warmupTasks` = 3 |
| G5 Leitner | The first graded answer of the day decides: correct on a scheduled item → box + 1; wrong → max(0, start-of-day box − 2), which also cancels that day's rise; hinted or second try → no change. Later answers that day and answers to unscheduled filler items can only lower the box. The box rises at most once a day. Intervals 0, 1, 2, 4, 7, 14 days for boxes 0–5; after a wrong answer, or a hinted or second-try answer on a due item, the item is due tomorrow. The state (`new`, `learning`, `mastered`) is derived, never stored; mastered = box ≥ 3 and correct answers on ≥ 2 days; `masteredAt` is set once. | `leitner` = `{ intervalDays: [0, 1, 2, 4, 7, 14], up: 1, down: 2, afterWrongDueDays: 1, retryDueDays: 1 }`, `mastery` = `{ minBox: 3, minCorrectDays: 2 }` |
| R3 additions | Gate bootstrap: the gate passes while fewer than 3 letters are introduced, so A, U and I start without the D5 conditions; D5 applies from the 4th step (O) on. With 1 the program deadlocks after A; 2 is the minimum (decision 34, open question 5). Late start: after a refusal by the gate alone, the gate is checked again later in the same session while at least 7 task slots (short: 5) remain. | `unlock.bootstrapLetters` = 3, `unlock.lateStart` = true, `unlock.lateStartMinSlots` = `{ short: 5, normal: 7 }` |
| G7 words | A reading word becomes available the day after its last letter or syllable was introduced; G7 says at once (R3; decision 36, open question 5). At most 2 first words per normal session (short: 1); none in an extra session and none after a checkpoint that found a weak day or the brake (decision 27). | `words.delayDays` = 1, `session.maxFirstWords` |
| Session (SPEC §5.1, G25, G27) | 20 / 12 tasks; limit of active (visible) time 10 / 6 min; the easy ending task from 45 s before the limit, in the last slot, and whenever nothing else can be planned (if no easy item qualifies otherwise, it may be one appearance over the G15 cap and then also follow its item after 1 other task; decision 37); an item at most 3 times per session (new item 5) with at least 2 other tasks between; out of the session after 2 errors; confusions from the last 14 days. | `session.*` |
| G13 correct position | Random, but never at one position in more than 2 tasks in a row. G13 word for word ("never twice in a row") would make every 2-option task alternate (decision 33). | `session.maxSamePositionInRow` = 2 |
| G8 E0 side path | 2 E0 tasks per normal session, 1 per short one, never blocking level 1; done when the last 3 sessions with E0 reach ≥ 80% over ≥ 3 answers. | `e0.*` |

Not in Etap 2 (owner context): audio playback, recording and generate-audio (Etap 3); export and import (Etap 3, decision 7); exercise screens (Etap 4–5); the parent gate (Etap 7).

## Ground rules for the implementer

- Work ONLY in the worktree `.worktrees/feat-content-engine` (branch `feat/content-engine`). Every command runs from its root. Never touch the `main` checkout.
- Do not modify `ANALIZA.md` or `SPEC.md`. `docs/UWAGI-DO-SPECYFIKACJI.md` and `docs/HOSTING.md` are maintained by the orchestrator: do not edit them either.
- Do the tasks in order, 1 → 36. Before every commit run the project gate `npm run lint && npm run typecheck && npm test` (project `CLAUDE.md`).
- Commits: Conventional Commits in English, no trailers (no `Co-Authored-By`); stage files by name (never `git add -A` or `git add .`); never `--no-verify`; make new commits, never amend.
- Plain strict TypeScript: no `any` (use `unknown` and narrowing), no `@ts-ignore`, type assertions only where this plan shows them.
- `src/engine` is pure: no `Date.now()`, `Math.random()`, IndexedDB or audio, and no function mutates its arguments. The day, the time and the RNG seed are injected.
- Tests are deterministic: fixed seeds (`createRng`, fixed fast-check seeds), fixed dates, no sleeps (the only wait is one `vi.waitFor` that polls for the `blocked` status in Task 29). Every new `*.test.ts` file of this plan (content, engine, storage, simulation, tooling) starts with `// @vitest-environment node`. Run one file with `npx vitest run <path>`.
- IndexedDB tests: `import 'fake-indexeddb/auto'` and a new `IDBFactory` before every test; classify errors by `error.name`; never `instanceof` on stored values. Inside a transaction or a migration step, `await` only that transaction's IndexedDB requests.
- Displayed text is uppercase Polish in NFC; type Polish letters as precomposed characters.
- Every user-facing UI string goes in `src/content/strings.pl.ts`. The spoken phrase texts are the one documented exception (decision 2 below).
- Never import `openmoji` from `src/`. Dependencies are pinned exactly (`.npmrc` has `save-exact=true`); never install `typescript@latest` (7.x).
- No personal data in code, tests or commits: no names, no e-mail addresses, no absolute local paths.
- Each file is written once, in its final form, by the task that lists it. The one exception is `src/storage/idbRepository.ts`: Task 28 writes a first version and Task 29 replaces it.
- If `prettier --check` complains about a file, run `npx prettier --write <that file>` and run the gate again. Keep the `// prettier-ignore` comments above the data tables of `curriculum.ts`.
- If an installed library's API differs from this plan, adapt minimally, keep the behaviour, and list the deviation in the final report. A rule violation reported by the simulation is an engine bug: fix the engine, not the check (Task 33, Step 4).

## Decisions on the research deviations and open questions

The three parts of this plan were written from research R1–R3 and listed their deviations and open questions. Each one is decided here; nothing below waits for an answer before implementation. Decisions 33–37 and the later parts of decisions 6, 9, 15–17, 25, 27 and 29 come from the review of the plan.

| # | Topic | Decision |
|---|---|---|
| 1 | `EnginePhraseKey` and `phraseTextViolations` live in `src/content/phrases.ts`, not in `src/engine/prompts.ts` (R3 contracts) | Accepted. `src/engine/prompts.ts` re-exports both, so the contract's import path works. SPEC §10 already lists `src/content/phrases.ts`. |
| 2 | Phrase texts are in `src/content/phrases.ts`, not in `src/content/strings.pl.ts` (R3 decision 26) | Accepted as the one exception to "UI texts only in `strings.pl.ts`": they are TTS source texts that the child hears and never sees, and the Etap 3 generate-audio script must import them from Node without the app config that `strings.pl.ts` pulls in. Task 35 writes the rule into `CLAUDE.md`. |
| 3 | LALA (SPEC §6) is left out: OpenMoji 17.0.0 has no plain doll and every word needs a picture | Accepted: 72 reading words instead of R1's 73. A self-drawn picture can bring it back later. |
| 4 | Y has no cue word (`cueWord: null`); E1 for Y plays the sound without "jak" and a picture | Accepted (UWAGI G3 allows "Y bez obrazka"). |
| 5 | Vowel order A U I O E Y (R1) versus SPEC §6's list A O U I E Y | A U I O E Y stays: the simulation numbers were measured with it. To change it, reorder the first six `STEPS` rows and run `npm run simulate`. |
| 6 | Additions beyond the contracts: `levelIndex`, `MULTI_LETTER_GRAPHEMES`, `decodingViolations`, `UNUSUAL_OPEN_SYLLABLES`, `pronunciationWarnings`, `firstSoundOf`, `asciiSlug`, `WordPicture`, `wordPictures`, `ENGINE_PHRASES`, `SCREEN_PHRASES`, `PHRASES`; Part B's `paramsProblems`, `ids.ts`, `progressRecords`, prompt helpers, `placeCorrect`, `blockedCorrectIndex`, `planEnding`, `e7PictureCount`, `taskItems`, test helpers; Part C's `progressMapOf` | Accepted. The contract types change in these places only, each with its decision: `Content.pictureConflicts` is new (15); `chooseE7Distractors` returns `WordId[]` (9); `BuildRequest.blockedCorrectIndex` replaces `previousCorrectIndex` (33); `EngineParams` gains `session.maxSamePositionInRow` (33) and `words.e7PreferredFromBox` (16). |
| 7 | R1 mapping: a word that R1 lists both as a cue and as a reading word gets role `reading`; its cue uses are derived (`LetterDef.cueWord`, `PhonemeDef.cueWords`, `ContentIndex.e3CueWords`). With this data every one of the 100 words is an E3 cue candidate of its first letter, and 11 reading words are also an E1 key word or an E0 cue word. Not modelled: letter IPA, audio fields (derived by convention `ph:`/`syl:`/`word:`), step rationale and word notes (comments only), `cue[].position`, level titles | Accepted. |
| 8 | Engine session split into `sessionStart.ts`, `sessionAnswer.ts`, `block.ts`, `planner.ts`, `candidates.ts` and `session.ts`; interfaces in `types.ts` plus `StartDecision`, `BlockEntry` and the alias `TodaySession` | Accepted. `session.ts` re-exports the public API, so the contract's import path is unchanged. |
| 9 | `chooseExtraTile` and `chooseE7Distractors` take an optional `exclude` set; `chooseE7Distractors` returns `options.e7` - 1 distractors as `WordId[]` instead of the pair `[WordId, WordId]` | Accepted: an item removed from the session never comes back as a tile or picture, and `options.e7` (3, SPEC §4) is the one place for the number of E7 pictures. |
| 10 | `addDays`, `daysBetween` and `rng.int` throw `RangeError` on invalid input (the R3 prototype's `rng.int(0)` returned 0) | Accepted (fail fast). The simulation's child model skips the call when there is no wrong tile (Task 32); this was the only caller that relied on `rng.int(0)`. |
| 11 | `answerTask` throws when the answer does not fit the task; `canResume` returns false for an item id with an unknown prefix | Accepted. |
| 12 | Behaviour made explicit: E1 names the cue word only when its first sound is the letter's phoneme; E7 shows at most one word new today; `confusions` ignores future-dated attempts and self pairs; `e0Status` sorts by date; the high-box boundary is `mastery.minBox`; the warm-up takes mastered items first (most overdue first), then the highest box; every deferred candidate is retried before planning gives up | Accepted. |
| 13 | Unlock window: UWAGI decision 5 says "the last (at least 5) first attempts", SPEC §5.2 says "the last 10 attempts" | 5 first attempts (D5). With window 10 at 80% the short-session criterion fails (84/100 in Part B's simulation); if the owner wants 10, set `unlock.minAccuracy` to 0.7 as well (100/100). |
| 14 | Soft rules: "no 4th same exercise in a row" (G8: a preference, not a limit), at most 4 practice types per session (G27), and "no confused partner" in easy tasks (implemented as "not preferred") | Accepted as soft rules: when only a 4th same exercise or a 5th type can be planned, it is planned. |
| 15 | E7 distractors (G13): when two distractors with the target's first syllable or grapheme do not exist | At least 1 of the 2 distractors must share it, drawn from all available words (`words.e7MinMatchingDistractors` = 1); otherwise the word skips E7 that day. The strict 2-of-2 rule gave 0 E7 tasks in 30 days (R3). The rule applies only to a target that another e7Eligible word of the curriculum matches (another stem and picture). Seven targets have no such word in the MVP (DOMY, ANANASY, CEBULA, DOM, FOKA, HIPOPOTAM, JAJO): under the rule as first written they never got E7, and DOM, a one-part word without E6, got no exercise at all. They take the best non-matching pictures (G13: "gdzie to możliwe"); `taskBuilder.test.ts` checks that every e7Eligible word of the MVP gets E7. Two words of a `pictureConflicts` pair in the content are never pictures of one task (G14: a shark is a fish, so REKINY would also answer RYBA). |
| 16 | Early sessions shorter than 12/20 tasks; E7 rare in the first month | Accepted as defaults (G8 allows short early sessions). E7 needs 3 available pictures (G4: from level 2b), and a multi-part word gets it only from the day after its first appearance. E7 comes before E6 from word box 2 (`words.e7PreferredFromBox`) and after it below box 2; a one-part word (KOT, DOM) has only E7. Reported to the owner (open questions 2 and 3). |
| 17 | `attempts` store keyed by `['sessionId', 'taskIndex', 'attemptNo']` (R3's `AttemptLog` has no id) | Accepted: deterministic, so a retried `put` overwrites instead of duplicating. So `AttemptLog` is one entry per attempt, not per tap or drop: a choice task logs its tap; E6, where one attempt fills several slots, logs the slot that decided it (the first slot with a wrong tile, or the first slot when all are right). `answerTask` throws on two entries with one `attemptNo`. |
| 18 | A 7th store `sessionState` (key `'current'`) with `Changeset.sessionState` (`null` deletes) | Accepted: R3 persists the running session after every answer. |
| 19 | `Settings` = `EngineSettings` + `childName`, `showMap`, `volume`; no `letterCase` (D4); no `personalWords` yet | Accepted. `normalizeSettings` fills new fields on read, so `personalWords` (G30) needs no migration later. |
| 20 | Database name `czytam-z-sowka` (R2's example was `czytanie`) | Accepted. It never changes after the first release and never follows `BASE_PATH`. |
| 21 | Repository API: `open()` (never rejects, resolves to `DbStatus`), `getStatus()`/`subscribe()` for `useSyncExternalStore`; `loadSnapshot(from)` returns every session but only attempts with `date >= from`; `RecordingKey` includes `rec:${string}` (G30); the in-memory repository writes through a private `writeChangeset`; panel strings `databaseStates.open`/`unavailable` are functions | Accepted. |
| 22 | Indexes `attempts.bySession` and `sessions.byDate` are unused until Etap 3–4 | Kept, so Etap 3–4 need no migration. |
| 23 | Part C repeated Part A's dependency task (install idb, fake-indexeddb, fast-check) | Dropped: Task 1 installs and pins all four packages. |
| 24 | Two 30-day simulations (Part B `tests/engine/simulation.test.ts`, Part C `tests/simulation/`) | ONE is kept: `tests/simulation/` (Tasks 32–33). Its checks import no engine function, so a bug shared by the engine and its checks cannot hide; it stores every day through the in-memory repository and reads it back; it prints the per-day report behind `npm run simulate`, which `README.md` explains. Part B's simulation and its child model are dropped; each of Part B's 81 mutations was also caught by a unit test outside that simulation. `checks.ts` follows R3's definitions (a new-today option, an easy warm-up task, G15 counting); with this plan's engine all 500 runs (five rows) report 0 violations. |
| 25 | Two property tests | Both kept; they test different things. Task 25 plays 2000 sessions on the engine's fixture content, about a fifth of them extra sessions, and checks the engine's own invariants (E6 solution, G13, G15, §4, no new material in an extra session, no task after the ending task, no session that ends without an ending task `planEnding` could have built). Task 34 is SPEC 13.4 on the real curriculum with fast-check and the engine-independent checks (the UWAGI wording of 13.4). |
| 26 | Should the simulation stay in `npm test`? Test time | Yes: SPEC §11 makes it part of the Etap 2 criterion ("`npm test` zielony; test symulujący 30 dni"). The five rows took 65 s in the last replay (`npm run simulate`; 69 s in the replay before it; the four rows of the earlier replays took 70–78 s), the whole suite 67 s (earlier 72–108 s); the time depends on the machine's load. Each row has a 120 s timeout; on a slower machine raise the timeout, never lower the 100 runs. |
| 27 | Weak-day rule and brake on a continued family and on first words (UWAGI names only "nowy krok") | They refuse continued families too: G6's intent is no new material on a weak day (SPEC §5.2: "nowy element nie jest wprowadzany"). After a checkpoint that found a weak day or the brake, the session also introduces no first word (`firstWordCandidates`; `session.test.ts`: "introduces no first word after a weak start (G6)", "introduces no first word while the brake holds (G6)"). On the engine before this rule, 24 of the 584 normal and 11 of the 289 short sessions with first words at p = 0.85 had such a checkpoint; now none has. An extra session introduces no first word either (G16). The simulation checks the steps at the first new-material task. |
| 28 | The simulation stores `sessionState` only at session start and end (storing it after every answer took 185.70 s instead of 44.18 s in Part C's sandbox) | Accepted. Resume is covered by the engine tests (Tasks 19 and 24) and the storage test of `sessionState` (Task 28). |
| 29 | Acceptance line | At least 95 of 100 seeded runs at p = 0.85, for normal and for short sessions (R3 §12); 0 rule violations in all five rows, including the p = 0.60 row with the gate at 60%, where the weak-day rule has to refuse (Task 33). The criterion is computed from the content (every `vowel` step and the steps of `letter:m` and `letter:l` started), not from a hard-coded letter list. Task 33's simulation gives 100/100 for normal and 97/100 for short sessions (seeds 6, 66 and 67 start L after day 30); R3's prototype gave 489/500 for short sessions. |
| 30 | A change of the numbers or of the curriculum | Run `npm run simulate` (it also runs in `npm test`). Task 35 writes this into `CLAUDE.md`. |
| 31 | OpenMoji attribution (CC BY-SA 4.0) | Not needed in Etap 2: no SVG ships and nothing in `src/` imports `openmoji`. The task that first copies SVGs into the app (Etap 4) adds the attribution to "O aplikacji" and `CREDITS.md` (UWAGI stack table). Drawing one unmodified SVG 2–3 times for a plural was not checked by a lawyer. |
| 32 | The brake rarely binds in the simulation (removing it broke 2 of 400 runs in Part C's sandbox) | Accepted. The brake is proved directly by unit tests (`program.test.ts`: "counts only graded box-0 letters and syllables", "brakes with more than 2 graded items in box 0") and checked in every simulated run by `brakeViolations` (Task 32). With the brake removed from this plan's engine, the p = 0.60 row with the gate at 60% reports 46 violations and p = 0.85 normal 3; the other three rows report none. |
| 33 | G13 correct position: UWAGI G13 "Ten sam cel i ta sama pozycja poprawnej odpowiedzi nie powtarzają się w kolejnych zadaniach", which R3 took word for word for the position (`previousCorrectIndex`) | Narrowed to "at most 2 tasks in a row at one position" (`session.maxSamePositionInRow` = 2). Word for word, a 2-option task (new items, warm-up, easy and ending tasks) has one free position after any choice task, so runs of 2-option tasks alternate left and right and a child can score by tapping "the other side" without reading, which is what G13 wants to prevent. The planner blocks a position only after the 2 tasks before both had the answer there (`blockedCorrectIndex`); `BuildRequest.blockedCorrectIndex` replaces R3's `previousCorrectIndex`, and `placeCorrect` draws from the other positions. `maxSamePositionInRow: 1` restores the literal rule. The invariant (Task 25) and the simulation check (Task 32, with its own literal 2) allow at most 2 in a row; `distractors.test.ts` shows that a 2-option answer can stay at position 0 ("puts a 2-option target at either position unless one is blocked"). Open question 5. |
| 34 | Gate bootstrap (`unlock.bootstrapLetters`, R3): the first letters start without the D5 gate | Kept at 3, as a declared departure from D5 (open question 5): A, U and I start without the gate; from the 4th step (O) D5 applies in full. 1 deadlocks the program after A, so 2 is the minimum (`paramsProblems`). Measured with Task 33's simulation (100 runs per row): with 2, p = 0.85 reaches the criterion in 100/100 normal runs (L median day 17) and 94/100 short runs (L median day 24, below the 95-run line), and 176 of 700 normal and 361 of 700 short sessions in days 1–7 have fewer than 5 tasks; with 3: 100/100 (day 15), 97/100 (day 21), 104 and 201 sessions. `params.test.ts` pins 3, so raising the parameter fails that test, and `gateViolations` uses its own literal (`GATE_FREE_LETTERS = 3`) instead of the parameter, so the simulation keeps checking the gate from the 4th letter on. |
| 35 | Brake kinds (UWAGI G6: "więcej niż 2 wprowadzone elementy z dowolnego poziomu") | Kept from R3 as a declared departure (open question 5): the brake counts letters and syllables in box 0 that have at least one graded answer (`brake.kinds` = letter, syllable). Never-answered items are left out because a consonant step introduces the letter and 3 syllables at once, the syllables as demo-only E4 tasks on the first day, so every consonant step would brake the next day before the child could answer (R3 §6.3). Words are left out because they are never program material (G7: no step, no gate, no step limit). Measured: with words counted, the brake refused 6 instead of 5 of the 3000 normal checkpoints at p = 0.85 and 0 of the short ones, and no row's result changed. Adding `'word'` to `brake.kinds` applies G6 word for word. |
| 36 | Word availability (UWAGI G7: a word is available "sam, gdy wszystkie jego grafemy i sylaby są wprowadzone") | Kept from R3 as a declared departure (open question 5): a reading word becomes available the day after its last letter or syllable was introduced (`words.delayDays` = 1). On the first day of a consonant its syllables are only demonstrated (demo-only E4, R3 rule 17), so without the delay a word could be read before the child had answered any of its syllables. `delayDays: 0` is the literal G7 (`program.test.ts`: "makes a word available on the same day with delayDays 0 (literal G7)"). Measured with Task 33's simulation at p = 0.85 (100 runs per row): with 0, 984 E7 tasks in the normal runs instead of 853 (median per run 10 instead of 9; 1 run without E7 instead of 6), L median day 16 instead of 15, short sessions 97/100 as with 1, no violations. |
| 37 | The ending task (SPEC §5.1 pt 5: "Zakończenie zawsze łatwym zadaniem") | `planEnding` plans an easy task (`planEasy`: a letter or syllable with no error in this session, 2 options, no new-today option) in the last slot, from 45 s before the time limit, and whenever nothing else can be planned. When no easy item qualifies, this one task may be one appearance over the G15 cap, and then also follow its item after 1 other task instead of 2. It never uses an item that left the session or had an error in it, and never the previous task's target. The session then ends `complete`; `noMaterial` now means that not even the ending could be built. That happens on days 1–2 (only A; then A and the new U, so no second option) and later when no letter or syllable without an error in the session can appear. Sessions without an ending task in Task 33's simulation (3000 sessions per row): p = 0.85 normal 271 (200 of them on days 1–2; before this decision 1017 sessions ended `noMaterial` without one), short 288 (200 on days 1–2); p = 0.60 normal and short 1833 each (200 each on days 1–2; which condition stopped the others was not measured). Tests: `planner.test.ts` ("lets the ending task go one appearance over the cap…", "lets the ending task follow its item after 1 other task…"), `session.test.ts` ("ends with an easy task when the material runs out (SPEC §5.1)"), and the property test (Task 25), which fails when a session ends without an ending task that `planEnding` could have built. Open question 3. |

## File structure

| Path | Responsibility | Task |
|---|---|---|
| `package.json`, `package-lock.json` | `idb` 8.0.4; dev: `fake-indexeddb` 6.2.9, `fast-check` 4.11.0, `openmoji` 17.0.0; script `simulate` | 1, 33 |
| `tests/tooling/dependencies.test.ts` | exact pins, TypeScript 6.0.x, idb on fake-indexeddb, seeded fast-check, OpenMoji data readable | 1 |
| `src/content/types.ts` | ids, audio keys, dates and the content model (R3 contracts §1–2, plus `Content.pictureConflicts`) plus `WordPicture` | 2 |
| `src/content/index.ts` | `LEVEL_ORDER`, `levelIndex`, `itemKindOf`, `indexContent` | 2 |
| `src/content/graphemes.ts` | G1 grapheme split, G2 decodability and pronunciation warnings, G3 first sound, id slugs | 3 |
| `src/content/curriculum.ts` | the MVP curriculum (`curriculum`, with its G14 picture conflicts) and the word pictures (`wordPictures`) | 4 |
| `src/content/phrases.ts` | `EnginePhraseKey`, the spoken phrase texts, the G19 rule `phraseTextViolations` | 5 |
| `tests/content/*.test.ts` | one test file per content module | 2–5 |
| `src/engine/types.ts` | engine data model and module interfaces (type-only; re-exports the content types) | 7 |
| `src/engine/params.ts` | `DEFAULT_ENGINE_PARAMS`, `paramsProblems` | 7 |
| `src/engine/rng.ts` | seeded RNG (`createRng`), `shuffle`, `pickOne` | 8 |
| `src/engine/dates.ts` | `addDays`, `daysBetween`, `isValidLocalDate` | 9 |
| `tests/engine/fixtures.ts` | hand-made content and builders for the engine tests | 10 |
| `src/engine/ids.ts` | item id guards and content lookups | 11 |
| `src/engine/leitner.ts` | G5 day ledger, derived state, known letters (Z4) | 12 |
| `src/engine/stats.ts` | grades, gate numbers, confusions, session accuracy, E0 status | 13 |
| `src/engine/prompts.ts` | prompts as audio keys, E4 demo, required audio, `canPlay` | 14 |
| `src/engine/program.ts` | steps, gate, brake, weak day, checkpoint decision, word availability, parent audio list | 15 |
| `src/engine/eligibility.ts` | item-to-exercise mapping (G4, G8, G16) | 16 |
| `src/engine/distractors.ts` | options, correct position, E6 extra tile, E7 distractors | 17 |
| `src/engine/taskBuilder.ts` | `buildTask` | 18 |
| `src/engine/sessionStart.ts` | `sessionForToday`, `startSession`, `canResume`, `taskItems` | 19 |
| `src/engine/sessionAnswer.ts` | `answerTask`, `sessionRecordOf` | 20 |
| `src/engine/block.ts` | `makeBlock` (new-material block queue) | 21 |
| `src/engine/planner.ts` | planning view, spacing, blocked correct position (G13), exercise choice, warm-up, easy and ending tasks | 22 |
| `src/engine/candidates.ts` | candidate lists, block tasks | 23 |
| `src/engine/session.ts` | `nextTask`; the public session API (re-exports) | 24 |
| `tests/engine/drive.ts` | plays whole sessions in tests | 24 |
| `tests/engine/invariants.ts` | `taskInvariantViolations` (13.4, G13, G15, G16, §4, §5.1) | 25 |
| `tests/engine/*.test.ts` | one test file per engine module, plus `sessionProperty.test.ts` | 7–25 |
| `src/storage/types.ts` | `Settings`, records, `Changeset`, `StoredSnapshot`, `DbStatus`, `Repository`; realm-safe helpers | 26 |
| `tests/storage/fixtures.ts` | fixed records for the storage tests | 26 |
| `src/storage/schema.ts` | `DB_NAME`, the frozen `AppDbV1`, `AppDb` | 27 |
| `src/storage/migrations.ts` | ordered steps, `SCHEMA_VERSION`, `runMigrations` (writes `meta` last) | 27 |
| `src/storage/db.ts` | `openAppDb` (aborts on a failing step, `meta` guard), storage errors, `isConnectionError` | 27 |
| `src/storage/idbRepository.ts` | IndexedDB `Repository`: one queue, one transaction per call, reopen once and retry once, status | 28, 29 |
| `src/storage/memoryRepository.ts` | in-memory `Repository` with the same behaviour | 30 |
| `src/storage/repositoryContext.ts` | React context and `useDbStatus()` | 31 |
| `src/content/strings.pl.ts`, `src/screens/parent/ParentScreen.tsx`, `src/main.tsx` | the "Baza danych" row; the repository opens at start | 31 |
| `tests/storage/*.test.ts`, `tests/screens/ParentScreen.test.tsx`, `e2e/start.spec.ts` | storage tests; the panel row in jsdom, Chromium and WebKit | 26–31 |
| `tests/simulation/childModel.ts` | seeded child; choice helpers | 32 |
| `tests/simulation/checks.ts` | checks for 13.4/G1–G3, G5, G6, G13, G14 and G15 that never call the engine | 32 |
| `tests/simulation/simulate.ts`, `tests/simulation/simulation.test.ts` | the 30-day driver over the in-memory repository; the five UWAGI rows | 33 |
| `tests/simulation/decodable.property.test.ts` | SPEC 13.4 on random progress states | 34 |
| `CLAUDE.md`, `README.md` | project rules; how to run and read the simulation; the tablet check | 35 |

Task order: Part A (Tasks 1–6) → Part B (Tasks 7–25) → Part C (Tasks 26–35) → Task 36. Each part needs the parts before it: Part B imports `src/content/*`; Part C stores the engine's types and drives the real engine in its simulation.

---

## Part A – Tooling and content (Tasks 1–6)

Part A pins the four Etap 2 libraries and builds `src/content/`: plain data and pure functions with no runtime dependency.
- `types.ts` holds the contract types (R3 `contracts.ts` §1–2, verbatim, plus `WordPicture`). Parts B and C import them from there and never define them again.
- `curriculum.ts` keeps R1's data as compact row tables and derives the `Content` object from them. Each derivation rule (ids, blends, graphemes, first sounds) is written once.
- `tests/content/curriculum.test.ts` checks the data against SPEC §6 and the UWAGI rules. Every check collects all violations and compares the list with `[]`, so one failing run prints every broken rule.
- Nothing in the app imports the content yet, so the app code does not change: a plain `npm run build` (no `BASE_PATH`) on the same day emits a main bundle of the same size (73.3 KB) and the same name before and after Part A. The name `index-<hash>.js` itself changes with the build day and `GITHUB_SHA`: both are compiled into the bundle (the parent panel shows them).

**Mapping from R1 (`content.json`) to the contract model**

| R1 | Here |
|---|---|
| `letters` (23) | `LetterDef`, built from the step rows: `phoneme` is the lowercase glyph; `vowel`; `continuant` (G10 list, checked); `step`; `cueWord` is the step's key word. The audio key is `ph:${phoneme}` by convention. |
| `introductionSequence` (25) | `StepDef` with the same ids. `kind` is `closed` when the row has no letter. |
| `syllables` (103) | `SyllableDef`, with `graphemes = toGraphemes(text)`. `blend`: open = [consonant, vowel], closed = [open syllable, final letter] (M5). |
| `levels[].syllables` | Not stored separately: a syllable's level is its step's level (R1's lists are equal to that). The tests check every word part against it (G11). |
| `words` (101) | `WordDef`. 28 cue-only words get `role: 'cue'` (no parts, never in E7); 72 reading words get `role: 'reading'` (LALA dropped). `firstSound = firstSoundOf(text)`; `image` is the OpenMoji hexcode. |
| word `image.annotation`, `image.copies` | `wordPictures: ReadonlyMap<WordId, WordPicture>`: UI data the engine does not read. |
| `phonemes` (5) + E0 cue entries | `PhonemeDef`, two cue words each: KOT, KURA / LIS, LEW / MIŚ, MYSZ / SOWA, SOK / DOM, DELFIN. |

**The curriculum per level** (Task 4):

| Level | Steps | Reading words | of them `e7Eligible` |
|---|---|---|---|
| 1 | 6 | 0 | 0 |
| 2 | 2 | 3 | 2 |
| 2b | 2 | 6 | 4 |
| 3 | 2 | 4 | 3 |
| 3b | 2 | 10 | 8 |
| 4 | 3 | 18 | 17 |
| 5 | 8 | 31 | 27 |

Level 0 has no step: its five E0 phonemes are a side path (G8). Level 5 runs closed-1 (KOT DOM NOS SOK LIS SER BUT), G, Z, closed-2, J, C, H, F, so C and G are 4 steps apart (G12).

### Task 1: Pin the Etap 2 libraries and check the test tooling

**Files:**
- Modify: `package.json`, `package-lock.json` (through `npm install`)
- Test: `tests/tooling/dependencies.test.ts` (create)

This test file is also the reference setup for IndexedDB tests. The storage tests of Part C (Tasks 26–30) copy its first lines and its `beforeEach`.

- [ ] **Step 1: Write the failing test**

Create `tests/tooling/dependencies.test.ts`:

```ts
// @vitest-environment node
// Etap 2 test tooling (research R2). Storage tests copy this setup: the node environment,
// fake-indexeddb and a brand-new IDBFactory before every test.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import fc from 'fast-check';
import { openDB } from 'idb';
import openmojiJson from 'openmoji/data/openmoji.json';
import { beforeEach, describe, expect, it } from 'vitest';
import packageJson from '../../package.json';

/** The fields of OpenMoji's data file read here (TypeScript types the 2 MB file as any[]). */
interface OpenMojiEntry {
  hexcode: string;
  annotation: string;
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

async function openSmokeDatabase() {
  return openDB('smoke', 1, {
    upgrade(db) {
      db.createObjectStore('kv');
    },
  });
}

describe('dependency pins', () => {
  it('pins every dependency to an exact version (CLAUDE.md, .npmrc save-exact)', () => {
    const versions = { ...packageJson.dependencies, ...packageJson.devDependencies };
    const loose = Object.entries(versions).filter(
      ([, version]) => !/^\d+\.\d+\.\d+$/.test(version),
    );
    expect(loose).toEqual([]);
  });

  it('keeps TypeScript on 6.0.x (TypeScript 7 has no API for typescript-eslint)', () => {
    expect(packageJson.devDependencies.typescript).toMatch(/^6\.0\.\d+$/);
  });
});

describe('Etap 2 test tooling', () => {
  it('stores and reads a value with idb on fake-indexeddb', async () => {
    const db = await openSmokeDatabase();
    await db.put('kv', 'value', 'key');
    expect(await db.get('kv', 'key')).toBe('value');
    db.close();
  });

  it('gives every test an empty database', async () => {
    const db = await openSmokeDatabase();
    expect(await db.count('kv')).toBe(0);
    db.close();
  });

  it('runs seeded fast-check properties', () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), (values) => {
        expect([...values].reverse().reverse()).toEqual(values);
      }),
      { seed: 42, numRuns: 100 },
    );
  });

  it('reads the OpenMoji 17.0.0 data file from the devDependency', () => {
    const openmoji = openmojiJson as OpenMojiEntry[];
    expect(openmoji).toHaveLength(4495);
    expect(openmoji.find((entry) => entry.hexcode === '1F989')?.annotation).toBe('owl');
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/tooling`
Expected: FAIL, because the packages are not installed yet:

```
 FAIL  tests/tooling/dependencies.test.ts [ tests/tooling/dependencies.test.ts ]
Error: Cannot find package 'fake-indexeddb/auto' imported from …/tests/tooling/dependencies.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

- [ ] **Step 3: Install the four packages at the exact versions**

```bash
npm install idb@8.0.4
npm install -D fake-indexeddb@6.2.9 fast-check@4.11.0 openmoji@17.0.0
npm ls idb fake-indexeddb fast-check openmoji
git diff package.json
```

Expected:
- `added 2 packages, changed 1 package, and audited 524 packages in …`, then `added 4 packages, and audited 528 packages in …` (the times vary). npm also prints its audit summary (`4 moderate severity vulnerabilities` on 2026-12-10, all in `glob` and `minimatch` under `vite-plugin-pwa` → `workbox-build`, an Etap 1 dependency) and an `allow-scripts` warning about `fsevents@2.3.3`; both were already there before this change.
- `npm ls` (it prints only the paths to the four named packages, so `pure-rand`, which `fast-check` brings, does not appear):

```
czytam-z-sowka@0.1.0 …
├── fake-indexeddb@6.2.9
├── fast-check@4.11.0
├── idb@8.0.4
├── openmoji@17.0.0
└─┬ vite-plugin-pwa@2.0.0
  └─┬ workbox-build@7.4.1
    ├─┬ workbox-background-sync@7.4.1
    │ └── idb@7.1.1
    └─┬ workbox-expiration@7.4.1
      └── idb@7.1.1
```

- `git diff package.json` adds exactly these four lines, with exact versions (no `^`):

```diff
     "@fontsource/andika": "5.3.1",
+    "idb": "8.0.4",
     "react": "19.3.1",
@@
     "eslint-plugin-react-refresh": "0.5.8",
+    "fake-indexeddb": "6.2.9",
+    "fast-check": "4.11.0",
     "globals": "17.15.0",
     "jsdom": "31.0.1",
+    "openmoji": "17.0.0",
     "prettier": "3.10.2",
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/tooling`
Expected: PASS.

```
 Test Files  1 passed (1)
      Tests  6 passed (6)
```

- [ ] **Step 5: Run the project gate**

Run: `npm run lint && npm run typecheck && npm test`
Expected:
- ESLint prints nothing.
- Prettier prints `All matched files use Prettier code style!`.
- `tsc -b` prints nothing.
- Then:

```
 Test Files  18 passed (18)
      Tests  112 passed (112)
```

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tests/tooling/dependencies.test.ts
git commit -m "build: add idb, fake-indexeddb, fast-check and openmoji for Etap 2"
```

---

### Task 2: Content model types and the content index

**Files:**
- Create: `src/content/types.ts`, `src/content/index.ts`
- Test: `tests/content/index.test.ts`

`types.ts` is contracts.ts sections 1–2 (identifiers, dates, keys, content model) plus `WordPicture` and `Content.pictureConflicts`: pairs of E7 words whose pictures could both answer either of them, which never share an E7 task (G14, decision 15). `index.ts` holds:
- `LEVEL_ORDER`: compare levels by index, never as strings ("2b" sits between "2" and "3").
- `itemKindOf`: reads an item's kind from its id prefix.
- `indexContent`: builds the lookup tables. It also derives the E3 cue words (G3): the words whose `firstSound` is the letter's phoneme and whose text starts with its glyph.

- [ ] **Step 1: Write the failing test**

Create `tests/content/index.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { LEVEL_ORDER, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import type { Content, ItemId, LevelId, WordDef } from '../../src/content/types';

function word(text: string, slug: string, firstSound: string | null, level: LevelId): WordDef {
  return {
    id: `word:${slug}`,
    text,
    role: 'cue',
    parts: [],
    graphemes: [],
    number: 'sg',
    image: '1F600',
    firstSound,
    level,
    e7Eligible: false,
    stem: slug,
  };
}

/** Four letters, one syllable and five cue words, two of which (CHOMIK, SIANO) have no first sound. */
const tiny: Content = {
  levelOrder: LEVEL_ORDER,
  letters: [
    {
      id: 'letter:a',
      glyph: 'A',
      phoneme: 'a',
      vowel: true,
      continuant: true,
      level: '1',
      step: 'step:a',
      cueWord: 'word:auto',
    },
    {
      id: 'letter:l',
      glyph: 'L',
      phoneme: 'l',
      vowel: false,
      continuant: true,
      level: '2',
      step: 'step:l',
      cueWord: 'word:lis',
    },
    {
      id: 'letter:c',
      glyph: 'C',
      phoneme: 'c',
      vowel: false,
      continuant: false,
      level: '5',
      step: 'step:c',
      cueWord: null,
    },
    {
      id: 'letter:s',
      glyph: 'S',
      phoneme: 's',
      vowel: false,
      continuant: true,
      level: '3b',
      step: 'step:s',
      cueWord: null,
    },
  ],
  syllables: [
    {
      id: 'syl:la',
      text: 'LA',
      graphemes: ['L', 'A'],
      kind: 'open',
      blend: ['letter:l', 'letter:a'],
      level: '2',
      step: 'step:l',
    },
  ],
  words: [
    word('AUTO', 'auto', 'a', '1'),
    word('LIS', 'lis', 'l', '0'),
    word('LEW', 'lew', 'l', '0'),
    word('CHOMIK', 'chomik', null, '5'),
    word('SIANO', 'siano', null, '3b'),
  ],
  phonemes: [{ id: 'phon:l', phoneme: 'l', cueWords: ['word:lis', 'word:lew'] }],
  steps: [
    { id: 'step:a', level: '1', kind: 'vowel', letter: 'letter:a', syllables: [] },
    { id: 'step:l', level: '2', kind: 'consonant', letter: 'letter:l', syllables: ['syl:la'] },
    { id: 'step:s', level: '3b', kind: 'consonant', letter: 'letter:s', syllables: [] },
    { id: 'step:c', level: '5', kind: 'consonant', letter: 'letter:c', syllables: [] },
  ],
  visualPairs: [],
  pictureConflicts: [],
};

describe('levels', () => {
  it('orders the program levels with 2b and 3b in between', () => {
    expect(LEVEL_ORDER).toEqual(['0', '1', '2', '2b', '3', '3b', '4', '5']);
    expect(levelIndex('2b')).toBeGreaterThan(levelIndex('2'));
    expect(levelIndex('2b')).toBeLessThan(levelIndex('3'));
    expect(levelIndex('5')).toBe(7);
  });
});

describe('itemKindOf', () => {
  it('reads the kind from the id prefix', () => {
    expect(itemKindOf('letter:m')).toBe('letter');
    expect(itemKindOf('syl:ma')).toBe('syllable');
    expect(itemKindOf('word:mis')).toBe('word');
    expect(itemKindOf('phon:k')).toBe('phoneme');
  });

  it('throws on an unknown prefix (e.g. a corrupted stored id)', () => {
    const stored: string = 'glyph:b';
    expect(() => itemKindOf(stored as ItemId)).toThrow('Unknown item id: glyph:b');
  });
});

describe('indexContent', () => {
  const index = indexContent(tiny);

  it('keeps the content and maps ids and glyphs', () => {
    expect(index.content).toBe(tiny);
    expect(index.lettersByGlyph.get('L')?.id).toBe('letter:l');
    expect(index.letters.get('letter:a')?.glyph).toBe('A');
    expect(index.syllables.get('syl:la')?.text).toBe('LA');
    expect(index.words.get('word:lew')?.text).toBe('LEW');
    expect(index.phonemes.get('phon:l')?.cueWords).toEqual(['word:lis', 'word:lew']);
    expect(index.steps.get('step:s')?.level).toBe('3b');
  });

  it('keeps the step order of the introduction sequence', () => {
    expect([...index.stepOrder]).toEqual([
      ['step:a', 0],
      ['step:l', 1],
      ['step:s', 2],
      ['step:c', 3],
    ]);
  });

  it('lists E3 cue words by first sound and first letter (G3)', () => {
    expect(index.e3CueWords.get('letter:a')).toEqual(['word:auto']);
    expect(index.e3CueWords.get('letter:l')).toEqual(['word:lis', 'word:lew']);
  });

  it('never offers a word without a first sound (CHOMIK, SIANO) as an E3 cue', () => {
    expect(index.e3CueWords.get('letter:c')).toEqual([]);
    expect(index.e3CueWords.get('letter:s')).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/content/index.test.ts`
Expected: FAIL.

```
 FAIL  tests/content/index.test.ts [ tests/content/index.test.ts ]
Error: Cannot find module '../../src/content/index' imported from …/tests/content/index.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

- [ ] **Step 3: Write the types**

Create `src/content/types.ts`:

```ts
/**
 * Shared identifiers and the content model (Etap 2 contracts, sections 1-2). Types only.
 * Conventions: displayed text is UPPERCASE Polish in Unicode NFC; dates are local calendar days
 * "YYYY-MM-DD" injected by the caller; time is injected epoch ms.
 */

/* ---------------------------------------------------------------------------------------------
 * Identifiers, dates, keys
 * ------------------------------------------------------------------------------------------- */

/** Program levels (SPEC §6 "etapy"); "0" is the E0 side path. Order: LEVEL_ORDER. */
export type LevelId = '0' | '1' | '2' | '2b' | '3' | '3b' | '4' | '5';

/** `letter:<lower>`, e.g. `letter:m`. One item per letter (MVP: uppercase glyph only, D4). */
export type LetterId = `letter:${string}`;
/** `syl:<lower>`, e.g. `syl:ma`; closed syllables too, e.g. `syl:kot`. */
export type SyllableId = `syl:${string}`;
/** `word:<ascii slug>`, e.g. `word:lody`, `word:mis` for MIŚ. */
export type WordId = `word:${string}`;
/** `phon:<lower>`, e.g. `phon:k`: E0 "first sound" item (G16 ItemKind "phoneme"). */
export type PhonemeId = `phon:${string}`;
export type ItemId = LetterId | SyllableId | WordId | PhonemeId;
export type ItemKind = 'letter' | 'syllable' | 'word' | 'phoneme';

/** `step:<slug>`, e.g. `step:a`, `step:m`, `step:closed-1`: one entry of introductionSequence. */
export type StepId = `step:${string}`;
/** OpenMoji hexcode of the picture, e.g. `1F98A`. */
export type ImageId = string;

/** Audio keys (G19). ph = parent-recorded phoneme, phr = generated phrase, sfx = sound effect. */
export type PhonemeAudioKey = `ph:${string}`;
export type SyllableAudioKey = `syl:${string}`;
export type WordAudioKey = `word:${string}`;
export type PhraseKey = `phr:${string}`;
export type SfxKey = `sfx:${string}`;
export type AudioKey = PhonemeAudioKey | SyllableAudioKey | WordAudioKey | PhraseKey | SfxKey;

/** Local calendar day "YYYY-MM-DD" (never a Date, never UTC-derived inside the engine). */
export type LocalDate = string;
/** Milliseconds since the epoch, injected by the caller. */
export type EpochMs = number;
export type SessionId = string;
export type Box = 0 | 1 | 2 | 3 | 4 | 5;

/* ---------------------------------------------------------------------------------------------
 * Content model (data in src/content/curriculum.ts)
 * ------------------------------------------------------------------------------------------- */

export interface LetterDef {
  id: LetterId;
  /** Uppercase NFC glyph shown to the child, e.g. "M". */
  glyph: string;
  /** Lowercase phoneme symbol; the audio key is `ph:${phoneme}`. */
  phoneme: string;
  vowel: boolean;
  /** G10: stretchable ("mmm") - vowels and M L S W Z F R N J H. E4 plays the phoneme only then. */
  continuant: boolean;
  level: LevelId;
  step: StepId;
  /** E1 "Mmm jak miś": a word whose first sound is this phoneme; null when none (Y). */
  cueWord: WordId | null;
}

export interface SyllableDef {
  id: SyllableId;
  /** Displayed text, e.g. "MA", "KOT". */
  text: string;
  /** toGraphemes(text). */
  graphemes: readonly string[];
  kind: 'open' | 'closed';
  /**
   * E4 blend parts, left to right: open = [consonant letter, vowel letter];
   * closed = [open syllable, final consonant letter], e.g. KOT = [syl:ko, letter:t].
   */
  blend: readonly [ItemId, ItemId];
  level: LevelId;
  step: StepId;
}

/** A syllable slot of a reading word: a syllable item, or the vowel's letter item (G11: O in O-KO). */
export type WordPart = SyllableId | LetterId;

export interface WordDef {
  id: WordId;
  /** Uppercase NFC text; displayed only when role is "reading". */
  text: string;
  /** G3: "cue" = heard + picture only (E0, E1, E3), never displayed; "reading" = displayed, validated. */
  role: 'cue' | 'reading';
  /** Reading words: hand-written syllable split (G11), joins back to `text`. Cue words: []. */
  parts: readonly WordPart[];
  graphemes: readonly string[];
  /** "To jest" (sg) / "To są" (pl) in E3 and E6 prompts (G19). */
  number: 'sg' | 'pl';
  image: ImageId;
  /** Phoneme of the first sound ("l" for LIS), null when unusable for E0/E3 (CHOMIK, SIANO). */
  firstSound: string | null;
  /** Reading: first level where it is decodable (validated). Cue: level where it is first used. */
  level: LevelId;
  /** G14: the picture alone names the word for a 5-year-old (E7 uses pictures as answers). */
  e7Eligible: boolean;
  /** G13 stem group: KOT and KOTY share "kot"; never two options of one stem in E7. */
  stem: string;
}

/** E0 side-path item: one phoneme heard at the start of its cue words. */
export interface PhonemeDef {
  id: PhonemeId;
  phoneme: string;
  cueWords: readonly WordId[];
}

/** One entry of introductionSequence (G7, D5): a vowel, a consonant with its family, or closed syllables. */
export interface StepDef {
  id: StepId;
  level: LevelId;
  kind: 'vowel' | 'consonant' | 'closed';
  /** The letter introduced by E1; null for closed-syllable steps. */
  letter: LetterId | null;
  /** Family syllables in introduction order ([] for vowels). */
  syllables: readonly SyllableId[];
}

export interface Content {
  levelOrder: readonly LevelId[];
  letters: readonly LetterDef[];
  syllables: readonly SyllableDef[];
  words: readonly WordDef[];
  /** E0 side path (level 0). */
  phonemes: readonly PhonemeDef[];
  /** introductionSequence: the engine always takes the first incomplete step. */
  steps: readonly StepDef[];
  /** G12 visually similar letters (C/G): never distractors for each other until both mastered. */
  visualPairs: readonly (readonly [LetterId, LetterId])[];
  /**
   * G13/G14 reading words whose pictures could both answer either word (a shark is a fish):
   * never two pictures of one E7 task.
   */
  pictureConflicts: readonly (readonly [WordId, WordId])[];
}

/** Lookup tables built once from Content (pure). */
export interface ContentIndex {
  content: Content;
  letters: ReadonlyMap<LetterId, LetterDef>;
  /** Uppercase glyph -> letter. */
  lettersByGlyph: ReadonlyMap<string, LetterDef>;
  syllables: ReadonlyMap<SyllableId, SyllableDef>;
  words: ReadonlyMap<WordId, WordDef>;
  phonemes: ReadonlyMap<PhonemeId, PhonemeDef>;
  steps: ReadonlyMap<StepId, StepDef>;
  /** Position of each step in content.steps. */
  stepOrder: ReadonlyMap<StepId, number>;
  /** E3 cue candidates per letter: words whose firstSound is the letter's phoneme and text starts with its glyph. */
  e3CueWords: ReadonlyMap<LetterId, readonly WordId[]>;
}

/**
 * How the UI draws a word's picture (addition to the R3 contracts; the engine does not read it).
 * `copies` > 1 draws the emoji 2-3 times for a plural (G13).
 */
export interface WordPicture {
  hexcode: ImageId;
  /** OpenMoji 17.0.0 `annotation` of the hexcode (a test compares it with openmoji.json). */
  annotation: string;
  copies: 1 | 2 | 3;
}
```

- [ ] **Step 4: Write the content index**

Create `src/content/index.ts`:

```ts
import type { Content, ContentIndex, ItemId, ItemKind, LetterId, LevelId, WordId } from './types';

/** Program levels in teaching order. Compare levels with levelIndex(), never as strings. */
export const LEVEL_ORDER: readonly LevelId[] = ['0', '1', '2', '2b', '3', '3b', '4', '5'];

/** Position of a level in LEVEL_ORDER ("2b" comes after "2" and before "3"). */
export function levelIndex(level: LevelId): number {
  return LEVEL_ORDER.indexOf(level);
}

/** Kind of an item from its id prefix (`letter:`, `syl:`, `word:`, `phon:`). */
export function itemKindOf(id: ItemId): ItemKind {
  if (id.startsWith('letter:')) return 'letter';
  if (id.startsWith('syl:')) return 'syllable';
  if (id.startsWith('word:')) return 'word';
  if (id.startsWith('phon:')) return 'phoneme';
  throw new Error(`Unknown item id: ${id}`);
}

/** Lookup tables built once from the content (pure; the content is not copied or changed). */
export function indexContent(content: Content): ContentIndex {
  const e3CueWords = new Map<LetterId, readonly WordId[]>(
    content.letters.map((letter) => [
      letter.id,
      content.words
        .filter((word) => word.firstSound === letter.phoneme && word.text.startsWith(letter.glyph))
        .map((word) => word.id),
    ]),
  );
  return {
    content,
    letters: new Map(content.letters.map((letter) => [letter.id, letter])),
    lettersByGlyph: new Map(content.letters.map((letter) => [letter.glyph, letter])),
    syllables: new Map(content.syllables.map((syllable) => [syllable.id, syllable])),
    words: new Map(content.words.map((word) => [word.id, word])),
    phonemes: new Map(content.phonemes.map((phoneme) => [phoneme.id, phoneme])),
    steps: new Map(content.steps.map((step) => [step.id, step])),
    stepOrder: new Map(content.steps.map((step, position) => [step.id, position])),
    e3CueWords,
  };
}
```

- [ ] **Step 5: Run the test again**

Run: `npx vitest run tests/content/index.test.ts`
Expected: PASS.

```
 Test Files  1 passed (1)
      Tests  7 passed (7)
```

- [ ] **Step 6: Run the project gate**

Run: `npm run lint && npm run typecheck && npm test`
Expected: lint and typecheck are clean, and then:

```
 Test Files  19 passed (19)
      Tests  119 passed (119)
```

- [ ] **Step 7: Commit**

```bash
git add src/content/types.ts src/content/index.ts tests/content/index.test.ts
git commit -m "feat(content): add the content model types and the content index"
```

---

### Task 3: Grapheme split and the decodability rules (G1, G2, G3)

**Files:**
- Create: `src/content/graphemes.ts`
- Test: `tests/content/graphemes.test.ts`

The rules:
- **G1.** `toGraphemes` takes the longest grapheme first: DZI, then DŹ DŻ DZ CH CZ RZ SZ, then the soft groups SI ZI CI NI.
- **G2 hard rules** (`decodingViolations`). An empty result means the text can be shown to a child who knows exactly the graphemes in `known`. A text fails when:
  - it contains a grapheme the child does not know yet;
  - it has S, Z, C, N or DZ before I;
  - it has a consonant + I + vowel;
  - it is not uppercase NFC Polish.
- **G2 warnings** (`pronunciationWarnings`):
  - final devoicing;
  - voicing assimilation;
  - N before K/G;
  - double letters;
  - AU/EU;
  - a word that starts with Y;
  - the unusual open syllables in `UNUSUAL_OPEN_SYLLABLES`.
- **G3.** `firstSoundOf` returns the phoneme of a word's first sound, or `null` when the word cannot be a cue: CHOMIK, SIANO, PIES.

With all 23 MVP letters known (level 5), SZAFA, CZAPKA, RZEKA, MUCHA, DZWON, PIES, ZIMA and KONIK must fail.

- [ ] **Step 1: Write the failing test**

Create `tests/content/graphemes.test.ts`:

```ts
// @vitest-environment node
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MULTI_LETTER_GRAPHEMES,
  asciiSlug,
  decodingViolations,
  firstSoundOf,
  pronunciationWarnings,
  toGraphemes,
} from '../../src/content/graphemes';

/** Every grapheme a child knows on level 5: the 23 MVP letters (SPEC §6 levels 1-5). */
const LEVEL_5 = new Set('AUIOEYMLTPDWKSBNRGZJCHF');

describe('toGraphemes (G1)', () => {
  it('takes the longest grapheme first', () => {
    expect(toGraphemes('SZAFA')).toEqual(['SZ', 'A', 'F', 'A']);
    expect(toGraphemes('DZIURA')).toEqual(['DZI', 'U', 'R', 'A']);
    expect(toGraphemes('SZCZUR')).toEqual(['SZ', 'CZ', 'U', 'R']);
    expect(toGraphemes('CHMURA')).toEqual(['CH', 'M', 'U', 'R', 'A']);
    expect(toGraphemes('DŻEM')).toEqual(['DŻ', 'E', 'M']);
    expect(toGraphemes('KONIK')).toEqual(['K', 'O', 'NI', 'K']);
  });

  it('splits words of single letters letter by letter, diacritics included', () => {
    expect(toGraphemes('KOTY')).toEqual(['K', 'O', 'T', 'Y']);
    expect(toGraphemes('MIŚ')).toEqual(['M', 'I', 'Ś']);
    expect(toGraphemes('')).toEqual([]);
  });

  it('joins back to the input and never leaves a longer grapheme unmatched (property)', () => {
    const letter = fc.constantFrom(...'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ');
    fc.assert(
      fc.property(fc.array(letter, { maxLength: 12 }), (letters) => {
        const text = letters.join('');
        const graphemes = toGraphemes(text);
        expect(graphemes.join('')).toBe(text);
        let position = 0;
        for (const grapheme of graphemes) {
          const longer = MULTI_LETTER_GRAPHEMES.filter(
            (multi) => multi.length > grapheme.length && text.startsWith(multi, position),
          );
          expect(longer).toEqual([]);
          position += grapheme.length;
        }
      }),
      { seed: 20261210, numRuns: 500 },
    );
  });
});

describe('decodingViolations (G1, G2)', () => {
  it.each(['SZAFA', 'CZAPKA', 'RZEKA', 'MUCHA', 'DZWON', 'PIES', 'ZIMA', 'KONIK'])(
    'rejects %s on level 5 (all MVP letters known)',
    (word) => {
      expect(decodingViolations(word, LEVEL_5)).not.toEqual([]);
    },
  );

  it.each(['NIEBO', 'SIANO', 'RAKIETA', 'BIEDRONKA', 'MIŚ', 'ŻABA', 'KUKURYDZA', 'DZIURA'])(
    'also rejects %s on level 5',
    (word) => {
      expect(decodingViolations(word, LEVEL_5)).not.toEqual([]);
    },
  );

  it.each(['MAMA', 'KOTY', 'LODY', 'KIWI', 'GITARA', 'HIPOPOTAM', 'KOALA', 'PANDA', 'SERCE'])(
    'accepts %s on level 5',
    (word) => {
      expect(decodingViolations(word, LEVEL_5)).toEqual([]);
    },
  );

  it('names the reasons', () => {
    expect(decodingViolations('SZAFA', LEVEL_5)).toEqual(['grapheme SZ is not known yet']);
    expect(decodingViolations('PIES', LEVEL_5)).toEqual([
      'G2: consonant + I + vowel (I only softens)',
    ]);
    expect(decodingViolations('ZIMA', LEVEL_5)).toEqual([
      'grapheme ZI is not known yet',
      'G2: S, Z, C, N or DZ before I (soft sound)',
    ]);
  });

  it('depends on what the child knows', () => {
    expect(decodingViolations('MAMA', new Set(['A']))).toEqual(['grapheme M is not known yet']);
    expect(decodingViolations('MAMA', new Set(['A', 'M']))).toEqual([]);
  });

  it('rejects lowercase, decomposed and non-letter text', () => {
    expect(decodingViolations('mama', LEVEL_5)).toContain('not uppercase');
    expect(decodingViolations('MIS\u0301', LEVEL_5)).toContain('not NFC');
    expect(decodingViolations('KOT!', LEVEL_5)).toContain('"!" is not a Polish uppercase letter');
    expect(decodingViolations('', LEVEL_5)).toEqual(['empty text']);
  });
});

describe('pronunciationWarnings (G2)', () => {
  it.each(['LEW', 'RYBKA', 'PIZZA', 'AUTO', 'KANGUR', 'ARBUZ', 'EURO', 'WALIZKA', 'TIPI', 'YETI'])(
    'warns about %s',
    (word) => {
      expect(pronunciationWarnings(word)).not.toEqual([]);
    },
  );

  it.each(['MAMA', 'KIWI', 'GITARA', 'HIPOPOTAM', 'KOALA', 'PANDA', 'SERCE', 'LISY', 'REKINY'])(
    'has nothing to say about %s',
    (word) => {
      expect(pronunciationWarnings(word)).toEqual([]);
    },
  );

  it('explains the warning', () => {
    expect(pronunciationWarnings('LEW')).toEqual([
      'final devoicing: final W is pronounced voiceless',
    ]);
    expect(pronunciationWarnings('RYBKA')).toEqual(['voicing assimilation in BK']);
    expect(pronunciationWarnings('KANGUR')).toEqual(['N before G is pronounced [ŋ]']);
    expect(pronunciationWarnings('TIPI')).toEqual([
      'contains TI: loanwords only (TIPI); the native spelling is TY',
    ]);
    expect(pronunciationWarnings('YETI')).toEqual([
      'starts with Y (no Polish word does)',
      'contains TI: loanwords only (TIPI); the native spelling is TY',
    ]);
  });
});

describe('firstSoundOf (G3)', () => {
  it('gives the first letter as a lowercase phoneme', () => {
    expect(firstSoundOf('LIS')).toBe('l');
    expect(firstSoundOf('AUTO')).toBe('a');
    expect(firstSoundOf('MIŚ')).toBe('m');
  });

  it('is null when the first sound is not a single letter of the word', () => {
    expect(firstSoundOf('CHOMIK')).toBeNull();
    expect(firstSoundOf('SIANO')).toBeNull();
    expect(firstSoundOf('PIES')).toBeNull();
    expect(firstSoundOf('')).toBeNull();
  });
});

describe('asciiSlug', () => {
  it('folds Polish letters and lowercases', () => {
    expect(asciiSlug('MIŚ')).toBe('mis');
    expect(asciiSlug('JABŁKO')).toBe('jablko');
    expect(asciiSlug('WĄŻ')).toBe('waz');
    expect(asciiSlug('TĘCZA')).toBe('tecza');
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/content/graphemes.test.ts`
Expected: FAIL.

```
 FAIL  tests/content/graphemes.test.ts [ tests/content/graphemes.test.ts ]
Error: Cannot find module '../../src/content/graphemes' imported from …/tests/content/graphemes.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

- [ ] **Step 3: Implement the rules**

Create `src/content/graphemes.ts`:

```ts
/**
 * Polish text rules for everything shown to the child (G1, G2, G3). Pure functions.
 * Displayed text is UPPERCASE NFC (D4), so every rule works on uppercase letters.
 */

/**
 * Graphemes written with more than one letter, longest first: the G1 digraphs and trigraph plus
 * the G2 soft groups SI, ZI, CI, NI (one sound each). None of them is taught in the MVP.
 */
export const MULTI_LETTER_GRAPHEMES: readonly string[] =
  'DZI DŹ DŻ DZ CH CZ RZ SZ SI ZI CI NI'.split(' ');

/** G1: longest-match split into graphemes, e.g. "SZAFA" -> ["SZ", "A", "F", "A"]. */
export function toGraphemes(text: string): string[] {
  const graphemes: string[] = [];
  let i = 0;
  while (i < text.length) {
    const grapheme =
      MULTI_LETTER_GRAPHEMES.find((g) => text.startsWith(g, i)) ??
      String.fromCodePoint(text.codePointAt(i) ?? 0xfffd);
    graphemes.push(grapheme);
    i += grapheme.length;
  }
  return graphemes;
}

const POLISH_UPPERCASE: ReadonlySet<string> = new Set('AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ');
/** G2 rule 1: S, Z, C, N or DZ before I spell a soft sound (SIANO, ZIMA, KONIK). */
const SOFT_BEFORE_I = /(?:S|Z|C|N|DZ)I/u;
/** G2 rule 2: consonant + I + vowel, where the I only softens (PIES, NIEBO, RAKIETA). */
const CONSONANT_I_VOWEL = /[BCDFGHJKLMNPRSTWZŁŃŚĆŹŻ]I[AĄEĘOÓUY]/u;

/**
 * G1 + G2 hard rules: every reason why `text` cannot be shown to a child who knows exactly the
 * graphemes in `known` (uppercase). An empty list means the text is decodable.
 */
export function decodingViolations(text: string, known: ReadonlySet<string>): string[] {
  const violations: string[] = [];
  if (text.length === 0) violations.push('empty text');
  if (text !== text.normalize('NFC')) violations.push('not NFC');
  if (text !== text.toUpperCase()) violations.push('not uppercase');
  for (const char of new Set(text)) {
    if (!POLISH_UPPERCASE.has(char)) violations.push(`"${char}" is not a Polish uppercase letter`);
  }
  for (const grapheme of new Set(toGraphemes(text))) {
    if (!known.has(grapheme)) violations.push(`grapheme ${grapheme} is not known yet`);
  }
  if (SOFT_BEFORE_I.test(text)) violations.push('G2: S, Z, C, N or DZ before I (soft sound)');
  if (CONSONANT_I_VOWEL.test(text)) violations.push('G2: consonant + I + vowel (I only softens)');
  return violations;
}

/**
 * Open syllables that G2 allows but the families leave out, with the reason (content notes,
 * appendix G). The soft SI, ZI, CI and NI are hard rules in decodingViolations instead.
 */
export const UNUSUAL_OPEN_SYLLABLES: Readonly<Record<string, string>> = {
  KY: 'rare loanwords only (KYNOLOG); Polish writes KI',
  GY: 'rare loanwords only (GYROS); Polish writes GI',
  JI: 'no word a 5-year-old knows',
  JY: 'no word a 5-year-old knows',
  LY: 'foreign words only; after L Polish writes I',
  TI: 'loanwords only (TIPI); the native spelling is TY',
  DI: 'loanwords only (DINOZAUR); DZI is another sound',
  RI: 'loanwords only (RIKSZA)',
  HY: 'rare (HYMN): no word a 5-year-old knows',
  FY: 'rare: no word a 5-year-old knows',
};

const VOICED_OBSTRUENTS: ReadonlySet<string> = new Set(
  'B D G W Z Ż Ź RZ DZ DŹ DŻ DZI ZI'.split(' '),
);
const VOICELESS_OBSTRUENTS: ReadonlySet<string> = new Set(
  'P T K F S C H Ś Ć SZ CZ CH SI CI'.split(' '),
);

/**
 * G2 soft rules: spelling and sound differ, so a displayed word needs a written justification
 * (LEW is said "lef", RYBKA "rypka", AUTO "awto"). An empty list means no warning.
 */
export function pronunciationWarnings(text: string): string[] {
  const warnings: string[] = [];
  const graphemes = toGraphemes(text);
  const last = graphemes.at(-1);
  if (last !== undefined && VOICED_OBSTRUENTS.has(last)) {
    warnings.push(`final devoicing: final ${last} is pronounced voiceless`);
  }
  graphemes.forEach((a, i) => {
    const b = graphemes[i + 1];
    if (b === undefined) return;
    const mixedVoicing =
      (VOICED_OBSTRUENTS.has(a) && VOICELESS_OBSTRUENTS.has(b)) ||
      (VOICELESS_OBSTRUENTS.has(a) && VOICED_OBSTRUENTS.has(b));
    if (mixedVoicing) warnings.push(`voicing assimilation in ${a}${b}`);
    if (a === 'N' && (b === 'K' || b === 'G')) warnings.push(`N before ${b} is pronounced [ŋ]`);
    if (a === b) warnings.push(`double letter ${a}${b}`);
  });
  if (/AU|EU/u.test(text)) warnings.push('AU or EU is pronounced [aw] or [ɛw]');
  if (text.startsWith('Y')) warnings.push('starts with Y (no Polish word does)');
  for (const [syllable, reason] of Object.entries(UNUSUAL_OPEN_SYLLABLES)) {
    if (text.includes(syllable)) warnings.push(`contains ${syllable}: ${reason}`);
  }
  return warnings;
}

/** Words whose first sound is softened by I + vowel (PIES): not usable for E0 or E3 (G3). */
const SOFTENED_START = /^[BCDFGHJKLMNPRSTWZŁŃŚĆŹŻ]I[AĄEĘOÓUY]/u;

/**
 * G3: phoneme of the first sound as a lowercase letter ("l" for LIS), or null when the word starts
 * with a multi-letter grapheme (CHOMIK, SIANO) or with consonant + I + vowel (PIES).
 */
export function firstSoundOf(text: string): string | null {
  const first = toGraphemes(text)[0];
  if (first === undefined || first.length !== 1 || SOFTENED_START.test(text)) return null;
  return first.toLowerCase();
}

const ASCII_FOLD: Readonly<Record<string, string>> = {
  Ą: 'A',
  Ć: 'C',
  Ę: 'E',
  Ł: 'L',
  Ń: 'N',
  Ó: 'O',
  Ś: 'S',
  Ź: 'Z',
  Ż: 'Z',
};

/** Id slug of a word: "MIŚ" -> "mis", "JABŁKO" -> "jablko". */
export function asciiSlug(text: string): string {
  return Array.from(text.toUpperCase(), (char) => ASCII_FOLD[char] ?? char)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/content/graphemes.test.ts`
Expected: PASS.

```
 Test Files  1 passed (1)
      Tests  54 passed (54)
```

- [ ] **Step 5: Run the project gate**

Run: `npm run lint && npm run typecheck && npm test`
Expected: lint and typecheck are clean, and then:

```
 Test Files  20 passed (20)
      Tests  173 passed (173)
```

- [ ] **Step 6: Commit**

```bash
git add src/content/graphemes.ts tests/content/graphemes.test.ts
git commit -m "feat(content): add grapheme splitting and the G1/G2 decodability rules"
```

---

### Task 4: The MVP curriculum and its validation tests

**Files:**
- Create: `src/content/curriculum.ts`
- Test: `tests/content/curriculum.test.ts`

**The test** checks every rule of the content. Each `it` collects all violations and ends with `expect(violations).toEqual([])`, so a failure prints the whole list (Step 7 shows it). It checks:
- **Counts and ids:** every id is built from its text and used once.
- **Letters and steps:**
  - the SPEC §6 letters sit on their levels, with the vowels and continuants (G10) marked;
  - each letter is introduced by exactly one step, vowel steps come first, and levels never go down;
  - similar letters (B/D, P/B, M/N) are never on one level;
  - C and G are never in adjacent steps (G12).
- **Syllables:**
  - each is in exactly one step, on that step's level;
  - CV/CVC shape, and blends per M5;
  - decodable on their level, with blend parts from their own step or an earlier one;
  - a family leaves out an open syllable only for a recorded reason (G2 soft, or `UNUSUAL_OPEN_SYLLABLES`).
- **Reading words:**
  - 60–100 of them, none before level 2;
  - decodable on their level (G1/G2);
  - each placed on the first level where it is readable;
  - parts join back into the word, and a one-letter part is a vowel (G11);
  - parts come from the level lists;
  - no pronunciation traps.
- **Cue words:**
  - never displayed: no parts, never in E7, always used as a cue;
  - each on the level where it is first heard;
  - a key word or E0 word starts with its letter's sound;
  - at least 3 E0 phonemes with at least 2 words each, and an E3 word for every vowel except Y.
- **Pictures:**
  - every hexcode exists in the OpenMoji 17.0.0 data of the devDependency, with the same annotation and no skin tone;
  - singular/plural pairs share a stem id, and every regular pair in the data is listed;
  - no picture is shared between stems;
  - picture conflicts (G14) join two `e7Eligible` words of different stems; RYBA and REKINY are one.
- **Coverage per level (G4):** E5 and E6 material from level 2, and at least 3 distinct E7 pictures and stems from level 2b.

**The data file** holds R1's rows. Under them are the functions that derive the `Content` model:
- ids follow the shared conventions: `letter:m`, `syl:ma`, `word:mis`, `phon:k`, `step:closed-1`;
- a one-letter word part is the vowel's letter item (G11: O-KO = `[letter:o, syl:ko]`);
- a closed syllable blends as open syllable + final letter (M5: KOT = `[syl:ko, letter:t]`).

- [ ] **Step 1: Write the failing test**

Create `tests/content/curriculum.test.ts`:

```ts
// @vitest-environment node
import openmojiJson from 'openmoji/data/openmoji.json';
import { describe, expect, it } from 'vitest';
import { curriculum, wordPictures } from '../../src/content/curriculum';
import {
  UNUSUAL_OPEN_SYLLABLES,
  asciiSlug,
  decodingViolations,
  pronunciationWarnings,
  toGraphemes,
} from '../../src/content/graphemes';
import { LEVEL_ORDER, indexContent, itemKindOf, levelIndex } from '../../src/content/index';
import type { ItemId, LevelId, StepId, WordDef, WordId } from '../../src/content/types';

/*
 * Every test collects all violations and compares the list with [], so a failure prints each
 * broken rule at once.
 */

/** Fields of OpenMoji 17.0.0 `data/openmoji.json` read here (TypeScript types the file as any[]). */
interface OpenMojiEntry {
  hexcode: string;
  annotation: string;
  /** '' for a base emoji, e.g. '1,2' for a skin-tone variant. */
  skintone: string;
}
const openmoji = new Map((openmojiJson as OpenMojiEntry[]).map((entry) => [entry.hexcode, entry]));

/** SPEC §6: the letters of each level. Only a SPEC change may change this table. */
const SPEC_LETTERS_BY_LEVEL: readonly (readonly [LevelId, string])[] = [
  ['1', 'AOUIEY'],
  ['2', 'ML'],
  ['2b', 'TP'],
  ['3', 'DW'],
  ['3b', 'KS'],
  ['4', 'BNR'],
  ['5', 'GZJCHF'],
];
/** SPEC §6: visually similar letters that never share a level. */
const SIMILAR_LETTERS: readonly (readonly [string, string])[] = [
  ['B', 'D'],
  ['P', 'B'],
  ['M', 'N'],
];
/** Singular and plural forms in the data (G13: each pair shares one stem). */
const SINGULAR_PLURAL: readonly (readonly [string, string])[] = [
  ['KOT', 'KOTY'],
  ['LIS', 'LISY'],
  ['DOM', 'DOMY'],
  ['BUT', 'BUTY'],
  ['BANAN', 'BANANY'],
  ['ROWER', 'ROWERY'],
  ['BALON', 'BALONY'],
  ['ROBOT', 'ROBOTY'],
  ['MOTYL', 'MOTYLE'],
  ['SAMOLOT', 'SAMOLOTY'],
  ['TULIPAN', 'TULIPANY'],
  ['LAMA', 'LAMY'],
  ['ANANAS', 'ANANASY'],
  ['POMIDOR', 'POMIDORY'],
  ['GORYL', 'GORYLE'],
];

const { letters, syllables, words, phonemes, steps } = curriculum;
const index = indexContent(curriculum);
const readingWords = words.filter((word) => word.role === 'reading');
const cueWords = words.filter((word) => word.role === 'cue');
const wordByText = new Map(words.map((word) => [word.text, word]));
const textOfItem = new Map<ItemId, string>([
  ...letters.map((letter): [ItemId, string] => [letter.id, letter.glyph]),
  ...syllables.map((syllable): [ItemId, string] => [syllable.id, syllable.text]),
]);
const levelOfItem = new Map<ItemId, LevelId>([
  ...letters.map((letter): [ItemId, LevelId] => [letter.id, letter.level]),
  ...syllables.map((syllable): [ItemId, LevelId] => [syllable.id, syllable.level]),
]);
const stepOfItem = new Map<ItemId, StepId>([
  ...letters.map((letter): [ItemId, StepId] => [letter.id, letter.step]),
  ...syllables.map((syllable): [ItemId, StepId] => [syllable.id, syllable.step]),
]);
const vowelIds = new Set<ItemId>(letters.filter((letter) => letter.vowel).map((l) => l.id));

const upTo = (level: LevelId, limit: LevelId): boolean => levelIndex(level) <= levelIndex(limit);
const glyphsUpTo = (limit: LevelId): Set<string> =>
  new Set(letters.filter((letter) => upTo(letter.level, limit)).map((letter) => letter.glyph));
const highest = (levels: readonly LevelId[]): LevelId =>
  levels.reduce((a, b) => (levelIndex(b) > levelIndex(a) ? b : a), LEVEL_ORDER[0] ?? '0');
const lowest = (levels: readonly LevelId[]): LevelId =>
  levels.reduce((a, b) => (levelIndex(b) < levelIndex(a) ? b : a), LEVEL_ORDER.at(-1) ?? '5');

describe('the curriculum as a whole', () => {
  it('holds the whole R1 draft except LALA, which has no picture', () => {
    expect({
      letters: letters.length,
      steps: steps.length,
      openSyllables: syllables.filter((syllable) => syllable.kind === 'open').length,
      closedSyllables: syllables.filter((syllable) => syllable.kind === 'closed').length,
      readingWords: readingWords.length,
      cueWords: cueWords.length,
      phonemes: phonemes.length,
    }).toEqual({
      letters: 23,
      steps: 25,
      openSyllables: 88,
      closedSyllables: 15,
      readingWords: 72,
      cueWords: 28,
      phonemes: 5,
    });
    expect(curriculum.levelOrder).toEqual(LEVEL_ORDER);
  });

  it('builds every id from its text, once', () => {
    const violations: string[] = [];
    const ids = [...letters, ...syllables, ...words, ...phonemes, ...steps].map((item) => item.id);
    for (const id of new Set(ids)) {
      const count = ids.filter((other) => other === id).length;
      if (count > 1) violations.push(`${id}: used ${count} times`);
    }
    for (const letter of letters) {
      if (letter.id !== `letter:${letter.glyph.toLowerCase()}`) violations.push(`${letter.id}: id`);
      if (letter.phoneme !== letter.glyph.toLowerCase()) violations.push(`${letter.id}: phoneme`);
    }
    for (const syllable of syllables) {
      if (syllable.id !== `syl:${syllable.text.toLowerCase()}`) {
        violations.push(`${syllable.id}: id`);
      }
      if (syllable.graphemes.join(' ') !== toGraphemes(syllable.text).join(' ')) {
        violations.push(`${syllable.id}: graphemes ${syllable.graphemes.join(' ')}`);
      }
    }
    for (const word of words) {
      if (word.id !== `word:${asciiSlug(word.text)}`) violations.push(`${word.id}: id`);
      if (word.text !== word.text.normalize('NFC') || word.text !== word.text.toUpperCase()) {
        violations.push(`${word.id}: text is not uppercase NFC`);
      }
      if (word.graphemes.join(' ') !== toGraphemes(word.text).join(' ')) {
        violations.push(`${word.id}: graphemes ${word.graphemes.join(' ')}`);
      }
      if (!/^[a-z0-9]+$/.test(word.stem)) violations.push(`${word.id}: stem "${word.stem}"`);
    }
    for (const phoneme of phonemes) {
      if (phoneme.id !== `phon:${phoneme.phoneme}`) violations.push(`${phoneme.id}: id`);
    }
    for (const step of steps) {
      if (!/^step:[a-z0-9-]+$/.test(step.id)) violations.push(`${step.id}: id`);
    }
    expect(violations).toEqual([]);
  });
});

describe('letters and steps (SPEC §6, G7, G10, G12)', () => {
  it('teaches the 23 MVP letters on their SPEC §6 levels', () => {
    const expected = SPEC_LETTERS_BY_LEVEL.flatMap(([level, glyphs]) =>
      Array.from(glyphs, (glyph) => `${glyph} on ${level}`),
    );
    const actual = letters.map((letter) => `${letter.glyph} on ${letter.level}`);
    expect(actual.sort()).toEqual(expected.sort());
  });

  it('marks the vowels and the continuants (G10)', () => {
    const glyphs = (filter: (vowel: boolean, continuant: boolean) => boolean): string[] =>
      letters
        .filter((letter) => filter(letter.vowel, letter.continuant))
        .map((letter) => letter.glyph)
        .sort();
    expect(glyphs((vowel) => vowel)).toEqual([...'AEIOUY']);
    expect(glyphs((_, continuant) => continuant)).toEqual([...'AEFHIJLMNORSUWYZ']);
  });

  it('introduces every letter in exactly one step, vowels first, levels never going down', () => {
    const violations: string[] = [];
    const firstNonVowel = steps.findIndex((step) => step.kind !== 'vowel');
    steps.forEach((step, position) => {
      const previous = steps[position - 1];
      if (previous !== undefined && levelIndex(step.level) < levelIndex(previous.level)) {
        violations.push(`${step.id}: level ${step.level} after ${previous.level}`);
      }
      if (step.kind === 'vowel' && position > firstNonVowel) {
        violations.push(`${step.id}: vowel step after a consonant or closed step`);
      }
      if (step.kind === 'closed') {
        if (step.letter !== null) violations.push(`${step.id}: a closed step introduces a letter`);
        if (step.syllables.length === 0) violations.push(`${step.id}: no syllables`);
        return;
      }
      const letter = step.letter === null ? undefined : index.letters.get(step.letter);
      if (letter === undefined) {
        violations.push(`${step.id}: no letter`);
        return;
      }
      if (letter.step !== step.id) {
        violations.push(`${step.id}: ${letter.id} points to ${letter.step}`);
      }
      if (letter.level !== step.level) {
        violations.push(`${step.id}: level differs from ${letter.id}`);
      }
      if (letter.vowel !== (step.kind === 'vowel')) {
        violations.push(`${step.id}: kind ${step.kind}`);
      }
      if (step.kind === 'vowel' && step.syllables.length > 0) {
        violations.push(`${step.id}: a vowel step has syllables`);
      }
      if (step.kind === 'consonant' && step.syllables.length === 0) {
        violations.push(`${step.id}: a consonant step without a syllable family`);
      }
    });
    for (const letter of letters) {
      const count = steps.filter((step) => step.letter === letter.id).length;
      if (count !== 1) violations.push(`${letter.id}: introduced by ${count} steps`);
    }
    expect(violations).toEqual([]);
  });

  it('never puts similar letters on one level (SPEC §6: B/D, P/B, M/N)', () => {
    const violations = SIMILAR_LETTERS.flatMap(([a, b]) => {
      const levelA = index.lettersByGlyph.get(a)?.level;
      const levelB = index.lettersByGlyph.get(b)?.level;
      return levelA === undefined || levelA === levelB ? [`${a}/${b} on level ${levelA}`] : [];
    });
    expect(violations).toEqual([]);
  });

  it('never introduces visually similar letters in adjacent steps (G12: C and G)', () => {
    expect(curriculum.visualPairs).toContainEqual(['letter:c', 'letter:g']);
    const violations = curriculum.visualPairs.flatMap(([a, b]) => {
      const stepA = index.letters.get(a)?.step;
      const stepB = index.letters.get(b)?.step;
      const positionA = stepA === undefined ? undefined : index.stepOrder.get(stepA);
      const positionB = stepB === undefined ? undefined : index.stepOrder.get(stepB);
      if (positionA === undefined || positionB === undefined) return [`${a}/${b}: no step`];
      return Math.abs(positionA - positionB) <= 1 ? [`${a}/${b}: ${stepA} next to ${stepB}`] : [];
    });
    expect(violations).toEqual([]);
  });
});

describe('syllables (G2, G7, G11, M5)', () => {
  it('puts every syllable in exactly one step, on the level of that step', () => {
    const violations: string[] = [];
    for (const syllable of syllables) {
      const listedIn = steps.filter((step) => step.syllables.includes(syllable.id));
      if (listedIn.length !== 1 || listedIn[0]?.id !== syllable.step) {
        violations.push(`${syllable.id}: listed in ${listedIn.map((step) => step.id).join(', ')}`);
      }
      if (index.steps.get(syllable.step)?.level !== syllable.level) {
        violations.push(`${syllable.id}: level ${syllable.level} differs from ${syllable.step}`);
      }
    }
    for (const step of steps) {
      for (const id of step.syllables) {
        if (!index.syllables.has(id)) violations.push(`${step.id}: unknown syllable ${id}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('builds open syllables as consonant + vowel and closed ones as open syllable + final letter', () => {
    const violations: string[] = [];
    for (const syllable of syllables) {
      const step = index.steps.get(syllable.step);
      const lower = syllable.graphemes.map((grapheme) => grapheme.toLowerCase());
      const shape = syllable.graphemes
        .map((grapheme) => (index.lettersByGlyph.get(grapheme)?.vowel === true ? 'V' : 'C'))
        .join('');
      const [first, second] = syllable.blend;
      if (syllable.kind === 'open') {
        if (shape !== 'CV') violations.push(`${syllable.text}: open syllable of shape ${shape}`);
        if (step?.kind !== 'consonant' || step.letter !== first) {
          violations.push(`${syllable.text}: not in the family of its consonant`);
        }
        if (first !== `letter:${lower[0]}` || second !== `letter:${lower[1]}`) {
          violations.push(`${syllable.text}: blend ${first} + ${second}`);
        }
      } else {
        if (shape !== 'CVC') violations.push(`${syllable.text}: closed syllable of shape ${shape}`);
        if (step?.kind !== 'closed') violations.push(`${syllable.text}: not in a closed step`);
        if (syllable.level !== '5') violations.push(`${syllable.text}: closed before level 5`);
        if (first !== `syl:${lower[0]}${lower[1]}` || second !== `letter:${lower[2]}`) {
          violations.push(`${syllable.text}: blend ${first} + ${second}`);
        }
      }
      for (const warning of pronunciationWarnings(syllable.text)) {
        violations.push(`${syllable.text}: ${warning}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('makes every syllable decodable on its level, from items of its own step or earlier', () => {
    const violations: string[] = [];
    for (const syllable of syllables) {
      for (const violation of decodingViolations(syllable.text, glyphsUpTo(syllable.level))) {
        violations.push(`${syllable.text} (level ${syllable.level}): ${violation}`);
      }
      const own = index.stepOrder.get(syllable.step) ?? -1;
      for (const part of syllable.blend) {
        const partStep = stepOfItem.get(part);
        const position = partStep === undefined ? undefined : index.stepOrder.get(partStep);
        if (position === undefined || position > own) {
          violations.push(
            `${syllable.text}: blend part ${part} is not introduced by ${syllable.step}`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('leaves an open syllable out of a family only for a recorded reason (G2, G7)', () => {
    const violations: string[] = [];
    const allGlyphs = new Set(letters.map((letter) => letter.glyph));
    const vowels = letters.filter((letter) => letter.vowel);
    for (const step of steps.filter((s) => s.kind === 'consonant')) {
      const consonant = step.letter === null ? undefined : index.letters.get(step.letter);
      if (consonant === undefined) continue;
      for (const vowel of vowels) {
        const text = consonant.glyph + vowel.glyph;
        const listed = step.syllables.includes(`syl:${text.toLowerCase()}`);
        const soft = decodingViolations(text, allGlyphs).length > 0;
        const reason = UNUSUAL_OPEN_SYLLABLES[text];
        if (listed && soft) violations.push(`${text}: listed, but soft (G2)`);
        if (listed && reason !== undefined) violations.push(`${text}: listed, but ${reason}`);
        if (!listed && !soft && reason === undefined) {
          violations.push(`family ${consonant.glyph} leaves out ${text} without a reason`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('reading words (G1, G2, G11)', () => {
  it('has 60-100 reading words (SPEC §6), from level 2 on', () => {
    expect(readingWords.length).toBeGreaterThanOrEqual(60);
    expect(readingWords.length).toBeLessThanOrEqual(100);
    const early = readingWords.filter((word) => levelIndex(word.level) < levelIndex('2'));
    expect(early.map((word) => word.text)).toEqual([]);
  });

  it('makes every reading word decodable on its level', () => {
    const violations = readingWords.flatMap((word) =>
      decodingViolations(word.text, glyphsUpTo(word.level)).map(
        (violation) => `${word.text} (level ${word.level}): ${violation}`,
      ),
    );
    expect(violations).toEqual([]);
  });

  it('puts every reading word on the first level where its letters and parts are known', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      const levels: LevelId[] = [];
      for (const item of [
        ...word.graphemes.map((grapheme) => index.lettersByGlyph.get(grapheme)?.id),
        ...word.parts,
      ]) {
        const level = item === undefined ? undefined : levelOfItem.get(item);
        if (level === undefined) {
          violations.push(`${word.text}: ${item ?? 'a grapheme'} is unknown`);
        } else {
          levels.push(level);
        }
      }
      const first = highest(levels);
      if (first !== word.level) {
        violations.push(`${word.text}: level ${word.level}, readable on ${first}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('splits every reading word into parts that join back into the word', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      const joined = word.parts.map((part) => textOfItem.get(part) ?? '?').join('');
      if (joined !== word.text) violations.push(`${word.text}: parts join into ${joined}`);
      for (const part of word.parts) {
        if (itemKindOf(part) === 'letter' && !vowelIds.has(part)) {
          violations.push(`${word.text}: one-letter part ${part} is not a vowel (G11)`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('uses only syllables from the level lists, introduced by the word level', () => {
    const violations: string[] = [];
    for (const word of readingWords) {
      for (const part of word.parts) {
        const level = levelOfItem.get(part);
        if (level === undefined) violations.push(`${word.text}: ${part} is in no level list`);
        else if (!upTo(level, word.level)) {
          violations.push(`${word.text} (level ${word.level}): ${part} is on level ${level}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('has no pronunciation traps (G2: none needs a justification today)', () => {
    const violations = readingWords.flatMap((word) =>
      pronunciationWarnings(word.text).map((warning) => `${word.text}: ${warning}`),
    );
    expect(violations).toEqual([]);
  });
});

describe('cue words (G3, G8)', () => {
  const cueUses = (word: WordDef): LevelId[] => [
    ...phonemes.filter((phoneme) => phoneme.cueWords.includes(word.id)).map((): LevelId => '0'),
    ...letters
      .filter(
        (letter) =>
          letter.cueWord === word.id || (index.e3CueWords.get(letter.id) ?? []).includes(word.id),
      )
      .map((letter) => letter.level),
  ];

  it('never displays a cue word: no parts, never in E7, always used as a cue', () => {
    const violations: string[] = [];
    for (const word of cueWords) {
      if (word.parts.length > 0) violations.push(`${word.text}: a cue word has parts`);
      if (word.e7Eligible) violations.push(`${word.text}: a cue word is e7Eligible`);
      if (cueUses(word).length === 0) violations.push(`${word.text}: never used as a cue`);
    }
    expect(violations).toEqual([]);
  });

  it('puts every cue word on the level where it is first heard', () => {
    const violations: string[] = [];
    for (const word of cueWords) {
      const first = lowest(cueUses(word));
      if (first !== word.level) {
        violations.push(`${word.text}: level ${word.level}, first used on ${first}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("starts every key word and E0 word with its letter's sound", () => {
    const violations: string[] = [];
    const check = (wordId: WordId, phoneme: string, glyph: string | null, use: string): void => {
      const word = index.words.get(wordId);
      if (word === undefined) violations.push(`${use}: unknown word ${wordId}`);
      else if (word.firstSound !== phoneme) {
        violations.push(`${use}: ${word.text} starts with ${word.firstSound ?? 'no single sound'}`);
      } else if (glyph !== null && word.graphemes[0] !== glyph) {
        violations.push(`${use}: ${word.text} does not start with ${glyph}`);
      }
    };
    for (const letter of letters) {
      if (letter.cueWord !== null) check(letter.cueWord, letter.phoneme, letter.glyph, letter.id);
      else if (letter.glyph !== 'Y') violations.push(`${letter.id}: no key word`);
    }
    if (phonemes.length < 3) violations.push(`only ${phonemes.length} E0 phonemes`);
    for (const phoneme of phonemes) {
      if (phoneme.cueWords.length < 2) violations.push(`${phoneme.id}: fewer than 2 words (G8)`);
      for (const wordId of phoneme.cueWords) check(wordId, phoneme.phoneme, null, phoneme.id);
    }
    for (const vowel of letters.filter((letter) => letter.vowel && letter.glyph !== 'Y')) {
      if ((index.e3CueWords.get(vowel.id) ?? []).length === 0) {
        violations.push(`${vowel.id}: no E3 word on level 1 (G8)`);
      }
    }
    expect(violations).toEqual([]);
  });
});

describe('pictures and stems (G13, G14)', () => {
  it('draws every word with an OpenMoji 17.0.0 picture from the devDependency', () => {
    const violations: string[] = [];
    for (const word of words) {
      const picture = wordPictures.get(word.id);
      if (picture === undefined) {
        violations.push(`${word.text}: no picture`);
        continue;
      }
      if (picture.hexcode !== word.image) violations.push(`${word.text}: image ${word.image}`);
      const entry = openmoji.get(picture.hexcode);
      if (entry === undefined) {
        violations.push(`${word.text}: ${picture.hexcode} is not in OpenMoji 17.0.0`);
        continue;
      }
      if (entry.annotation !== picture.annotation) {
        violations.push(`${word.text}: ${picture.hexcode} is "${entry.annotation}"`);
      }
      if (entry.skintone !== '') {
        violations.push(`${word.text}: ${picture.hexcode} has a skin tone`);
      }
    }
    if (wordPictures.size !== words.length) {
      violations.push(`${wordPictures.size} pictures for ${words.length} words`);
    }
    expect(violations).toEqual([]);
  });

  it('gives singular and plural forms one stem id', () => {
    const violations: string[] = [];
    for (const [singular, plural] of SINGULAR_PLURAL) {
      const one = wordByText.get(singular);
      const many = wordByText.get(plural);
      if (one === undefined || many === undefined) {
        violations.push(`${singular}/${plural}: missing`);
        continue;
      }
      if (one.number !== 'sg' || many.number !== 'pl') {
        violations.push(`${singular}/${plural}: number`);
      }
      if (one.stem !== many.stem) {
        violations.push(`${singular}/${plural}: ${one.stem} vs ${many.stem}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('lists every regular singular/plural pair of the data in SINGULAR_PLURAL', () => {
    const listed = new Set(SINGULAR_PLURAL.map(([singular, plural]) => `${singular}/${plural}`));
    const unlisted: string[] = [];
    for (const one of words.filter((word) => word.number === 'sg')) {
      const plurals = [one.text, one.text.slice(0, -1)].flatMap((base) =>
        ['Y', 'E', 'I'].map((ending) => base + ending),
      );
      for (const many of words.filter((word) => word.number === 'pl')) {
        const pair = `${one.text}/${many.text}`;
        if (plurals.includes(many.text) && !listed.has(pair)) unlisted.push(pair);
      }
    }
    expect(unlisted).toEqual([]);
  });

  it('never shares a picture between stems, and never draws one stem twice the same way', () => {
    const violations: string[] = [];
    for (const a of words) {
      for (const b of words) {
        if (a.id >= b.id || a.image !== b.image) continue;
        if (a.stem !== b.stem) violations.push(`${a.text}/${b.text}: one picture, two stems`);
        else if (wordPictures.get(a.id)?.copies === wordPictures.get(b.id)?.copies) {
          violations.push(`${a.text}/${b.text}: same stem, identical picture`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('lists picture conflicts only between E7 words of different stems (RYBA and REKINY, G14)', () => {
    expect(curriculum.pictureConflicts).toContainEqual(['word:ryba', 'word:rekiny']);
    const violations = curriculum.pictureConflicts.flatMap(([a, b]) => {
      const one = index.words.get(a);
      const other = index.words.get(b);
      if (one === undefined || other === undefined) return [`${a}/${b}: unknown word`];
      if (!one.e7Eligible || !other.e7Eligible) return [`${a}/${b}: not both e7Eligible`];
      return one.stem === other.stem ? [`${a}/${b}: one stem (already kept apart)`] : [];
    });
    expect(violations).toEqual([]);
  });
});

describe('coverage per level (G4)', () => {
  it('has material for E5 and E6 from level 2 and for E7 from level 2b', () => {
    const violations: string[] = [];
    for (const level of LEVEL_ORDER.slice(levelIndex('2'))) {
      const syllablesSoFar = syllables.filter((syllable) => upTo(syllable.level, level)).length;
      const wordsSoFar = readingWords.filter((word) => upTo(word.level, level));
      const e6Words = wordsSoFar.filter((word) => word.parts.length >= 2).length;
      const e7Words = wordsSoFar.filter((word) => word.e7Eligible);
      const e7Pictures = Math.min(
        new Set(e7Words.map((word) => word.image)).size,
        new Set(e7Words.map((word) => word.stem)).size,
      );
      if (syllablesSoFar < 2) violations.push(`level ${level}: ${syllablesSoFar} syllables for E5`);
      if (e6Words < 1) violations.push(`level ${level}: no word of 2+ parts for E6`);
      if (upTo('2b', level) && e7Pictures < 3) {
        violations.push(`level ${level}: ${e7Pictures} distinct E7 pictures and stems (need 3)`);
      }
    }
    expect(violations).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/content/curriculum.test.ts`
Expected: FAIL.

```
 FAIL  tests/content/curriculum.test.ts [ tests/content/curriculum.test.ts ]
Error: Cannot find module '../../src/content/curriculum' imported from …/tests/content/curriculum.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

- [ ] **Step 3: Write the curriculum**

Create `src/content/curriculum.ts`. Copy the tables exactly, including the `// prettier-ignore` lines:

```ts
/**
 * The MVP curriculum (Etap 2): letters, syllable families, words and the introduction sequence.
 * Data from the R1 content draft, with ids in the shared conventions (`letter:m`, `syl:ma`,
 * `word:mis`, `phon:k`, `step:m`). The rows below are the data; the functions under them only
 * derive the content model. tests/content/curriculum.test.ts checks every rule.
 *
 * Owner defaults (easy to change):
 * - D4: uppercase only. Lowercase can come later as new glyph items without renaming these ids.
 * - Vowel order A U I O E Y: reorder the first six STEPS rows to change it.
 * - Y has no cue word, because no Polish word starts with Y (G3). E1 for Y plays its sound alone.
 * - LALA (R1) is left out: OpenMoji 17.0.0 has no plain doll and every word needs a picture.
 */
import { asciiSlug, firstSoundOf, toGraphemes } from './graphemes';
import { LEVEL_ORDER } from './index';
import type {
  Content,
  LetterDef,
  LetterId,
  LevelId,
  PhonemeDef,
  StepDef,
  StepId,
  SyllableDef,
  SyllableId,
  WordDef,
  WordId,
  WordPart,
  WordPicture,
} from './types';

/**
 * One step of the introduction sequence (G7, D5): a vowel, a consonant with its family of open
 * syllables, or a group of closed syllables (letter null).
 */
type StepRow = readonly [
  slug: string,
  level: LevelId,
  letter: string | null,
  keyWord: WordId | null,
  syllables: readonly string[],
];
/** E0 side path (level 0): a phoneme and its cue words (G8: at least two). */
type PhonemeRow = readonly [phoneme: string, cueWords: readonly WordId[]];
/** Heard with a picture, never displayed (G3). Level: where the word is first used. */
type CueWordRow = readonly [
  text: string,
  level: LevelId,
  number: 'sg' | 'pl',
  stem: string,
  hexcode: string,
  annotation: string,
];
/** Displayed word: hand-written parts (G11), first decodable level, picture, E7 flag (G14). */
type ReadingWordRow = readonly [
  text: string,
  level: LevelId,
  parts: readonly string[],
  number: 'sg' | 'pl',
  stem: string,
  hexcode: string,
  annotation: string,
  copies: 1 | 2 | 3,
  e7Eligible: boolean,
];

/*
 * Why this order (R1). The tests re-check every rule after a change.
 * - Vowels first. A, U and I are the corner vowels (the most different sounds). U and O, and I and
 *   Y, sound alike, so they are kept apart. Y is last: no Polish word starts with Y.
 * - M and L (level 2) can be stretched (mmm) and give MAMA and LAMA. T and P (2b) give LUPA,
 *   MAMUTY, MAPA and MOTYLE, the first words for E7. D comes after P, so T and D are not next to
 *   each other.
 * - B comes 4 steps after D and 5 after P (SPEC §6 similar letters). N stands between B and R
 *   (similar bowls) and far from M. M and W (upside-down shapes) are on different levels.
 * - Closed syllables come in two group steps on level 5, built only from letters of levels 1-4,
 *   each ending in a voiceless or sonorant consonant (no final devoicing).
 * - G comes 4 steps before C (G12: C and G never one after another). J, C, H and F end the program:
 *   few reading words use them (H: HIPOPOTAM; F: FASOLA, FOKA, TELEFONY; J and C: two each).
 * - A family leaves out an open syllable only for a reason the tests know: SI, ZI, CI and NI spell
 *   soft sounds (G2), and UNUSUAL_OPEN_SYLLABLES in graphemes.ts lists the rest (KY, LY, TI, ...).
 */
// [slug, level, new letter, E1 key word, syllables in introduction order]
// prettier-ignore
const STEPS: readonly StepRow[] = [
  ['a',        '1',  'A',  'word:auto',       []],
  ['u',        '1',  'U',  'word:ucho',       []],
  ['i',        '1',  'I',  'word:igla',       []],
  ['o',        '1',  'O',  'word:oko',        []],
  ['e',        '1',  'E',  'word:elf',        []],
  ['y',        '1',  'Y',  null,              []],
  ['m',        '2',  'M',  'word:mis',        ['MA', 'MO', 'MY', 'ME', 'MI', 'MU']],
  ['l',        '2',  'L',  'word:lis',        ['LA', 'LO', 'LE', 'LI', 'LU']],
  ['t',        '2b', 'T',  'word:tecza',      ['TA', 'TY', 'TO', 'TU', 'TE']],
  ['p',        '2b', 'P',  'word:papuga',     ['PA', 'PO', 'PU', 'PE', 'PI', 'PY']],
  ['d',        '3',  'D',  'word:dom',        ['DA', 'DO', 'DY', 'DU', 'DE']],
  ['w',        '3',  'W',  'word:waz',        ['WA', 'WO', 'WE', 'WI', 'WY', 'WU']],
  ['k',        '3b', 'K',  'word:kot',        ['KA', 'KO', 'KI', 'KU', 'KE']],
  ['s',        '3b', 'S',  'word:sowa',       ['SA', 'SO', 'SY', 'SU', 'SE']],
  ['b',        '4',  'B',  'word:balon',      ['BA', 'BO', 'BU', 'BY', 'BE', 'BI']],
  ['n',        '4',  'N',  'word:nos',        ['NA', 'NY', 'NO', 'NU', 'NE']],
  ['r',        '4',  'R',  'word:rakieta',    ['RA', 'RO', 'RY', 'RE', 'RU']],
  ['closed-1', '5',  null, null,              ['KOT', 'DOM', 'NOS', 'SOK', 'LIS', 'SER', 'BUT']],
  ['g',        '5',  'G',  'word:goryl',      ['GA', 'GO', 'GI', 'GU', 'GE']],
  ['z',        '5',  'Z',  'word:zebra',      ['ZA', 'ZU', 'ZE', 'ZO', 'ZY']],
  ['closed-2', '5',  null, null,              ['NAN', 'WER', 'LON', 'LOT', 'BOT', 'TYL', 'PAN', 'TAM']],
  ['j',        '5',  'J',  'word:jez',        ['JA', 'JO', 'JU', 'JE']],
  ['c',        '5',  'C',  'word:cytryna',    ['CE', 'CA', 'CO', 'CU', 'CY']],
  ['h',        '5',  'H',  'word:helikopter', ['HI', 'HA', 'HO', 'HU', 'HE']],
  ['f',        '5',  'F',  'word:foka',       ['FA', 'FO', 'FU', 'FE', 'FI']],
];

// [phoneme, cue words]
// prettier-ignore
const E0_PHONEMES: readonly PhonemeRow[] = [
  ['k', ['word:kot', 'word:kura']],
  ['l', ['word:lis', 'word:lew']],
  ['m', ['word:mis', 'word:mysz']],
  ['s', ['word:sowa', 'word:sok']],
  ['d', ['word:dom', 'word:delfin']],
];

// To check with the child (R1): does the child know UFO, INDYK, ELF, IGŁA, OSIOŁ and ARBUZ?
// [text, level of first use, number, stem, OpenMoji hexcode, OpenMoji annotation]
// prettier-ignore
const CUE_WORDS: readonly CueWordRow[] = [
  ['AUTO',       '1',  'sg', 'auto',       '1F697', 'automobile'],
  ['ANANAS',     '1',  'sg', 'ananas',     '1F34D', 'pineapple'],
  ['ARBUZ',      '1',  'sg', 'arbuz',      '1F349', 'watermelon'],
  ['OSIOŁ',      '1',  'sg', 'osiol',      '1FACF', 'donkey'],
  ['UCHO',       '1',  'sg', 'ucho',       '1F442', 'ear'],
  ['USTA',       '1',  'pl', 'usta',       '1F444', 'mouth'],
  ['UFO',        '1',  'sg', 'ufo',        '1F6F8', 'flying saucer'],
  ['IGŁA',       '1',  'sg', 'igla',       '1FAA1', 'sewing needle'],
  ['INDYK',      '1',  'sg', 'indyk',      '1F983', 'turkey'],
  ['ELF',        '1',  'sg', 'elf',        '1F9DD', 'elf'],
  ['MIŚ',        '0',  'sg', 'mis',        '1F9F8', 'teddy bear'],
  ['MYSZ',       '0',  'sg', 'mysz',       '1F42D', 'mouse face'],
  ['LEW',        '0',  'sg', 'lew',        '1F981', 'lion'],
  ['TĘCZA',      '2b', 'sg', 'tecza',      '1F308', 'rainbow'],
  ['TORT',       '2b', 'sg', 'tort',       '1F382', 'birthday cake'],
  ['POMIDOR',    '2b', 'sg', 'pomidor',    '1F345', 'tomato'],
  ['DELFIN',     '0',  'sg', 'delfin',     '1F42C', 'dolphin'],
  ['WĄŻ',        '3',  'sg', 'waz',        '1F40D', 'snake'],
  ['WILK',       '3',  'sg', 'wilk',       '1F43A', 'wolf'],
  ['RAKIETA',    '4',  'sg', 'rakieta',    '1F680', 'rocket'],
  ['GORYL',      '5',  'sg', 'goryl',      '1F98D', 'gorilla'],
  ['ZEBRA',      '5',  'sg', 'zebra',      '1F993', 'zebra'],
  ['ZAMEK',      '5',  'sg', 'zamek',      '1F3F0', 'castle'],
  ['JEŻ',        '5',  'sg', 'jez',        '1F994', 'hedgehog'],
  ['JABŁKO',     '5',  'sg', 'jablko',     '1F34E', 'red apple'],
  ['CYTRYNA',    '5',  'sg', 'cytryna',    '1F34B', 'lemon'],
  ['HELIKOPTER', '5',  'sg', 'helikopter', '1F681', 'helicopter'],
  ['FRYTKI',     '5',  'pl', 'frytki',     '1F35F', 'french fries'],
];

/*
 * To check with the child (R1):
 * - e7Eligible true (the picture alone must name the word): LUPA, MAMUTY, LOKOMOTYWA, NUTY, SOK,
 *   TULIPANY (the weakest picture), JAJO, MEDUZA, PARASOLE and TELEFONY.
 * - e7Eligible false (could become true): PALETA, AWOKADO, ZUPA and JAGODY.
 * - Does the child know LUPA, MEDUZA, AWOKADO, MAMUTY and KOALA?
 */
// [text, level, parts, number, stem, OpenMoji hexcode, OpenMoji annotation, copies, e7Eligible]
// prettier-ignore
const READING_WORDS: readonly ReadingWordRow[] = [
  // Level 2
  ['LAMA',       '2',  ['LA', 'MA'],                   'sg', 'lama',       '1F999',            'llama',                        1, true],
  ['LAMY',       '2',  ['LA', 'MY'],                   'pl', 'lama',       '1F999',            'llama',                        3, true],
  ['MAMA',       '2',  ['MA', 'MA'],                   'sg', 'mama',       '1F469-200D-1F467', 'family: woman, girl',          1, false],
  // Level 2b
  ['LUPA',       '2b', ['LU', 'PA'],                   'sg', 'lupa',       '1F50D',            'magnifying glass tilted left', 1, true],
  ['MAMUTY',     '2b', ['MA', 'MU', 'TY'],             'pl', 'mamut',      '1F9A3',            'mammoth',                      3, true],
  ['MAPA',       '2b', ['MA', 'PA'],                   'sg', 'mapa',       '1F5FA',            'world map',                    1, true],
  ['MOTYLE',     '2b', ['MO', 'TY', 'LE'],             'pl', 'motyl',      '1F98B',            'butterfly',                    3, true],
  ['PALETA',     '2b', ['PA', 'LE', 'TA'],             'sg', 'paleta',     '1F3A8',            'artist palette',               1, false],
  ['TATA',       '2b', ['TA', 'TA'],                   'sg', 'tata',       '1F468-200D-1F467', 'family: man, girl',            1, false],
  // Level 3
  ['DOMY',       '3',  ['DO', 'MY'],                   'pl', 'dom',        '1F3D8',            'houses',                       1, true],
  ['LODY',       '3',  ['LO', 'DY'],                   'pl', 'lody',       '1F366',            'soft ice cream',               1, true],
  ['MEDALE',     '3',  ['ME', 'DA', 'LE'],             'pl', 'medal',      '1F3C5',            'sports medal',                 3, true],
  ['WODA',       '3',  ['WO', 'DA'],                   'sg', 'woda',       '1F4A7',            'droplet',                      1, false],
  // Level 3b
  ['AWOKADO',    '3b', ['A', 'WO', 'KA', 'DO'],        'sg', 'awokado',    '1F951',            'avocado',                      1, false],
  ['KAWA',       '3b', ['KA', 'WA'],                   'sg', 'kawa',       '2615',             'hot beverage',                 1, false],
  ['KIWI',       '3b', ['KI', 'WI'],                   'sg', 'kiwi',       '1F95D',            'kiwi fruit',                   1, true],
  ['KOALA',      '3b', ['KO', 'A', 'LA'],              'sg', 'koala',      '1F428',            'koala',                        1, true],
  ['KOTY',       '3b', ['KO', 'TY'],                   'pl', 'kot',        '1F408',            'cat',                          3, true],
  ['LISY',       '3b', ['LI', 'SY'],                   'pl', 'lis',        '1F98A',            'fox',                          3, true],
  ['LOKOMOTYWA', '3b', ['LO', 'KO', 'MO', 'TY', 'WA'], 'sg', 'lokomotywa', '1F682',            'locomotive',                   1, true],
  ['OKO',        '3b', ['O', 'KO'],                    'sg', 'oko',        '1F441',            'eye',                          1, true],
  ['SAMOLOTY',   '3b', ['SA', 'MO', 'LO', 'TY'],       'pl', 'samolot',    '2708',             'airplane',                     3, true],
  ['SOWA',       '3b', ['SO', 'WA'],                   'sg', 'sowa',       '1F989',            'owl',                          1, true],
  // Level 4
  ['ANANASY',    '4',  ['A', 'NA', 'NA', 'SY'],        'pl', 'ananas',     '1F34D',            'pineapple',                    3, true],
  ['BALONY',     '4',  ['BA', 'LO', 'NY'],             'pl', 'balon',      '1F388',            'balloon',                      3, true],
  ['BANANY',     '4',  ['BA', 'NA', 'NY'],             'pl', 'banan',      '1F34C',            'banana',                       3, true],
  ['BUTY',       '4',  ['BU', 'TY'],                   'pl', 'but',        '1F45F',            'running shoe',                 2, true],
  ['KANAPA',     '4',  ['KA', 'NA', 'PA'],             'sg', 'kanapa',     '1F6CB',            'couch and lamp',               1, false],
  ['KORONA',     '4',  ['KO', 'RO', 'NA'],             'sg', 'korona',     '1F451',            'crown',                        1, true],
  ['KURA',       '4',  ['KU', 'RA'],                   'sg', 'kura',       '1F414',            'chicken',                      1, true],
  ['MOTORY',     '4',  ['MO', 'TO', 'RY'],             'pl', 'motor',      '1F3CD',            'motorcycle',                   3, true],
  ['NUTY',       '4',  ['NU', 'TY'],                   'pl', 'nuta',       '1F3B5',            'musical note',                 1, true],
  ['OKULARY',    '4',  ['O', 'KU', 'LA', 'RY'],        'pl', 'okulary',    '1F453',            'glasses',                      1, true],
  ['PARASOLE',   '4',  ['PA', 'RA', 'SO', 'LE'],       'pl', 'parasol',    '2602',             'umbrella',                     3, true],
  ['POMIDORY',   '4',  ['PO', 'MI', 'DO', 'RY'],       'pl', 'pomidor',    '1F345',            'tomato',                       3, true],
  ['REKINY',     '4',  ['RE', 'KI', 'NY'],             'pl', 'rekin',      '1F988',            'shark',                        3, true],
  ['ROBAKI',     '4',  ['RO', 'BA', 'KI'],             'pl', 'robak',      '1FAB1',            'worm',                         3, true],
  ['ROBOTY',     '4',  ['RO', 'BO', 'TY'],             'pl', 'robot',      '1F916',            'robot',                        3, true],
  ['ROWERY',     '4',  ['RO', 'WE', 'RY'],             'pl', 'rower',      '1F6B2',            'bicycle',                      3, true],
  ['RYBA',       '4',  ['RY', 'BA'],                   'sg', 'ryba',       '1F41F',            'fish',                         1, true],
  ['TULIPANY',   '4',  ['TU', 'LI', 'PA', 'NY'],       'pl', 'tulipan',    '1F337',            'tulip',                        3, true],
  // Level 5
  ['BALON',      '5',  ['BA', 'LON'],                  'sg', 'balon',      '1F388',            'balloon',                      1, true],
  ['BANAN',      '5',  ['BA', 'NAN'],                  'sg', 'banan',      '1F34C',            'banana',                       1, true],
  ['BUT',        '5',  ['BUT'],                        'sg', 'but',        '1F45E',            'man’s shoe',                   1, true],
  ['CEBULA',     '5',  ['CE', 'BU', 'LA'],             'sg', 'cebula',     '1F9C5',            'onion',                        1, true],
  ['DOM',        '5',  ['DOM'],                        'sg', 'dom',        '1F3E0',            'house',                        1, true],
  ['FASOLA',     '5',  ['FA', 'SO', 'LA'],             'sg', 'fasola',     '1FAD8',            'beans',                        1, false],
  ['FOKA',       '5',  ['FO', 'KA'],                   'sg', 'foka',       '1F9AD',            'seal',                         1, true],
  ['GAZETA',     '5',  ['GA', 'ZE', 'TA'],             'sg', 'gazeta',     '1F4F0',            'newspaper',                    1, false],
  ['GITARA',     '5',  ['GI', 'TA', 'RA'],             'sg', 'gitara',     '1F3B8',            'guitar',                       1, true],
  ['GORYLE',     '5',  ['GO', 'RY', 'LE'],             'pl', 'goryl',      '1F98D',            'gorilla',                      3, true],
  ['HIPOPOTAM',  '5',  ['HI', 'PO', 'PO', 'TAM'],      'sg', 'hipopotam',  '1F99B',            'hippopotamus',                 1, true],
  ['JAGODY',     '5',  ['JA', 'GO', 'DY'],             'pl', 'jagoda',     '1FAD0',            'blueberries',                  1, false],
  ['JAJO',       '5',  ['JA', 'JO'],                   'sg', 'jajo',       '1F95A',            'egg',                          1, true],
  ['KOT',        '5',  ['KOT'],                        'sg', 'kot',        '1F408',            'cat',                          1, true],
  ['KOZA',       '5',  ['KO', 'ZA'],                   'sg', 'koza',       '1F410',            'goat',                         1, true],
  ['LIS',        '5',  ['LIS'],                        'sg', 'lis',        '1F98A',            'fox',                          1, true],
  ['MEDUZA',     '5',  ['ME', 'DU', 'ZA'],             'sg', 'meduza',     '1FABC',            'jellyfish',                    1, true],
  ['MOTYL',      '5',  ['MO', 'TYL'],                  'sg', 'motyl',      '1F98B',            'butterfly',                    1, true],
  ['NOGA',       '5',  ['NO', 'GA'],                   'sg', 'noga',       '1F9B5',            'leg',                          1, true],
  ['NOS',        '5',  ['NOS'],                        'sg', 'nos',        '1F443',            'nose',                         1, true],
  ['PANDA',      '5',  ['PAN', 'DA'],                  'sg', 'panda',      '1F43C',            'panda',                        1, true],
  ['PAPUGA',     '5',  ['PA', 'PU', 'GA'],             'sg', 'papuga',     '1F99C',            'parrot',                       1, true],
  ['ROBOT',      '5',  ['RO', 'BOT'],                  'sg', 'robot',      '1F916',            'robot',                        1, true],
  ['ROWER',      '5',  ['RO', 'WER'],                  'sg', 'rower',      '1F6B2',            'bicycle',                      1, true],
  ['SAMOLOT',    '5',  ['SA', 'MO', 'LOT'],            'sg', 'samolot',    '2708',             'airplane',                     1, true],
  ['SER',        '5',  ['SER'],                        'sg', 'ser',        '1F9C0',            'cheese wedge',                 1, true],
  ['SERCE',      '5',  ['SER', 'CE'],                  'sg', 'serce',      '2764',             'red heart',                    1, true],
  ['SOK',        '5',  ['SOK'],                        'sg', 'sok',        '1F9C3',            'beverage box',                 1, true],
  ['TELEFONY',   '5',  ['TE', 'LE', 'FO', 'NY'],       'pl', 'telefon',    '1F4F1',            'mobile phone',                 3, true],
  ['TULIPAN',    '5',  ['TU', 'LI', 'PAN'],            'sg', 'tulipan',    '1F337',            'tulip',                        1, true],
  ['ZUPA',       '5',  ['ZU', 'PA'],                   'sg', 'zupa',       '1F372',            'pot of food',                  1, false],
];

const VOWELS: ReadonlySet<string> = new Set('AOUIEY');
/** G10: sounds that can be stretched ("mmm"): the vowels and M L S W Z F R N J H. */
const CONTINUANTS: ReadonlySet<string> = new Set('AOUIEYMLSWZFRNJH');

const letterId = (glyph: string): LetterId => `letter:${glyph.toLowerCase()}`;
const syllableId = (text: string): SyllableId => `syl:${text.toLowerCase()}`;
const wordId = (text: string): WordId => `word:${asciiSlug(text)}`;
const stepId = (slug: string): StepId => `step:${slug}`;
/** G11: a one-letter part (the O of O-KO) is the vowel's letter item, not a syllable. */
const partId = (text: string): WordPart => (text.length === 1 ? letterId(text) : syllableId(text));

function lettersOf([slug, level, glyph, keyWord]: StepRow): LetterDef[] {
  if (glyph === null) return [];
  return [
    {
      id: letterId(glyph),
      glyph,
      phoneme: glyph.toLowerCase(),
      vowel: VOWELS.has(glyph),
      continuant: CONTINUANTS.has(glyph),
      level,
      step: stepId(slug),
      cueWord: keyWord,
    },
  ];
}

function syllablesOf([slug, level, glyph, , texts]: StepRow): SyllableDef[] {
  return texts.map((text): SyllableDef => ({
    id: syllableId(text),
    text,
    graphemes: toGraphemes(text),
    kind: glyph === null ? 'closed' : 'open',
    // Open: [consonant, vowel]. Closed (M5): [open syllable, final letter], KOT = KO + T.
    blend:
      glyph === null
        ? [syllableId(text.slice(0, 2)), letterId(text.slice(2))]
        : [letterId(text.slice(0, 1)), letterId(text.slice(1))],
    level,
    step: stepId(slug),
  }));
}

function stepOf([slug, level, glyph, , texts]: StepRow): StepDef {
  return {
    id: stepId(slug),
    level,
    kind: glyph === null ? 'closed' : VOWELS.has(glyph) ? 'vowel' : 'consonant',
    letter: glyph === null ? null : letterId(glyph),
    syllables: texts.map(syllableId),
  };
}

function cueWordOf([text, level, number, stem, hexcode]: CueWordRow): WordDef {
  return {
    id: wordId(text),
    text,
    role: 'cue',
    parts: [],
    graphemes: toGraphemes(text),
    number,
    image: hexcode,
    firstSound: firstSoundOf(text),
    level,
    e7Eligible: false,
    stem,
  };
}

function readingWordOf(row: ReadingWordRow): WordDef {
  const [text, level, parts, number, stem, hexcode, , , e7Eligible] = row;
  return {
    id: wordId(text),
    text,
    role: 'reading',
    parts: parts.map(partId),
    graphemes: toGraphemes(text),
    number,
    image: hexcode,
    firstSound: firstSoundOf(text),
    level,
    e7Eligible,
    stem,
  };
}

/** The whole MVP content. The engine reads it through indexContent(curriculum). */
export const curriculum: Content = {
  levelOrder: LEVEL_ORDER,
  letters: STEPS.flatMap(lettersOf),
  syllables: STEPS.flatMap(syllablesOf),
  words: [...CUE_WORDS.map(cueWordOf), ...READING_WORDS.map(readingWordOf)],
  phonemes: E0_PHONEMES.map(([phoneme, cueWords]): PhonemeDef => ({
    id: `phon:${phoneme}`,
    phoneme,
    cueWords,
  })),
  steps: STEPS.map(stepOf),
  visualPairs: [['letter:c', 'letter:g']],
  // A shark is a fish: REKINY would also answer RYBA (G14). Add any new pair of this kind here.
  pictureConflicts: [['word:ryba', 'word:rekiny']],
};

/** How the UI draws each word's picture (OpenMoji 17.0.0; plurals may repeat the emoji, G13). */
export const wordPictures: ReadonlyMap<WordId, WordPicture> = new Map([
  ...CUE_WORDS.map(([text, , , , hexcode, annotation]): [WordId, WordPicture] => [
    wordId(text),
    { hexcode, annotation, copies: 1 },
  ]),
  ...READING_WORDS.map(([text, , , , , hexcode, annotation, copies]): [WordId, WordPicture] => [
    wordId(text),
    { hexcode, annotation, copies },
  ]),
]);
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/content/curriculum.test.ts`
Expected: PASS.

```
 Test Files  1 passed (1)
      Tests  26 passed (26)
```

- [ ] **Step 5: Run the project gate**

Run: `npm run lint && npm run typecheck && npm test`
Expected: lint and typecheck are clean, and then:

```
 Test Files  21 passed (21)
      Tests  199 passed (199)
```

- [ ] **Step 6: Commit**

```bash
git add src/content/curriculum.ts tests/content/curriculum.test.ts
git commit -m "feat(content): add the MVP curriculum with its validation tests"
```

- [ ] **Step 7: Check that a broken curriculum prints every violation (no commit)**

Move step K from level 3b to level 4, run the test, then restore the file:

```bash
perl -pi -e "s/\['k',        '3b', 'K'/['k',        '4',  'K'/" src/content/curriculum.ts
git diff --unified=0 src/content/curriculum.ts
npx vitest run tests/content/curriculum.test.ts
git restore src/content/curriculum.ts
git status --short
```

Expected: the diff changes one line, `['k',        '3b', 'K', …` → `['k',        '4',  'K', …`. Five tests fail:

```
     × teaches the 23 MVP letters on their SPEC §6 levels
     × introduces every letter in exactly one step, vowels first, levels never going down
     × makes every reading word decodable on its level
     × puts every reading word on the first level where its letters and parts are known
     × uses only syllables from the level lists, introduced by the word level
      Tests  5 failed | 21 passed (26)
```

The decodability failure lists all seven words:

```
 FAIL  tests/content/curriculum.test.ts > reading words (G1, G2, G11) > makes every reading word decodable on its level
AssertionError: expected [ …(7) ] to deeply equal []

- Expected
+ Received

- []
+ [
+   "AWOKADO (level 3b): grapheme K is not known yet",
+   "KAWA (level 3b): grapheme K is not known yet",
+   "KIWI (level 3b): grapheme K is not known yet",
+   "KOALA (level 3b): grapheme K is not known yet",
+   "KOTY (level 3b): grapheme K is not known yet",
+   "LOKOMOTYWA (level 3b): grapheme K is not known yet",
+   "OKO (level 3b): grapheme K is not known yet",
+ ]
```

After `git restore`, `git status --short` prints nothing.

Evidence collected while writing this plan (not a step): 12 single changes to `curriculum.ts`, each run against this test. Every change failed the intended check:

| Change | Failing tests (among others) |
|---|---|
| KOTY on level 3 | makes every reading word decodable on its level |
| LAMA on level 2b | puts every reading word on the first level where its letters and parts are known |
| SOWA parts SO + MA | splits every reading word into parts that join back into the word |
| MY removed from the M family | uses only syllables from the level lists…; leaves an open syllable out of a family only for a recorded reason |
| cue words derived with `e7Eligible: true` | never displays a cue word: no parts, never in E7, always used as a cue |
| key word of S = KOT | starts every key word and E0 word with its letter's sound |
| D on level 4 | never puts similar letters on one level (SPEC §6: B/D, P/B, M/N) |
| step C moved right after G | never introduces visually similar letters in adjacent steps (G12: C and G) |
| owl hexcode `1F98X` | draws every word with an OpenMoji 17.0.0 picture from the devDependency |
| KOTY stem `koty` | gives singular and plural forms one stem id |
| LUPA, MAMUTY, MAPA not `e7Eligible` | has material for E5 and E6 from level 2 and for E7 from level 2b |
| LY added to the L family | builds open syllables as consonant + vowel…; leaves an open syllable out of a family only for a recorded reason |

---

### Task 5: Engine phrases and the G19 text rule

**Files:**
- Create: `src/content/phrases.ts`
- Test: `tests/content/phrases.test.ts`

**Prompts.** A prompt is a sequence of audio keys. A letter's sound always comes from the parent's recording (`ph:*`), never from TTS.

**G19 rule.** A phrase text may not contain:
- a standalone uppercase letter;
- a standalone lowercase letter other than a, i, o, u, w, z;
- a letter repeated 3 or more times;
- a one-letter word at the start.

**Keys and texts.** The keys and texts are the R3 phrase table (engine-design §9). `phr:popros_rodzica` is the screen phrase marked "UI" there. The module has no runtime import, so a Node script (Etap 3 generate-audio) can read it.

- [ ] **Step 1: Write the failing test**

Create `tests/content/phrases.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ENGINE_PHRASES,
  PHRASES,
  SCREEN_PHRASES,
  phraseTextViolations,
} from '../../src/content/phrases';

describe('phrases (G19)', () => {
  it('has a text for every engine phrase key of the R3 table, in its order', () => {
    expect(Object.keys(ENGINE_PHRASES)).toEqual([
      'phr:posluchaj',
      'phr:na_jaka_gloske_zaczyna_sie_to_slowo',
      'phr:to_jest_literka',
      'phr:jak',
      'phr:gdzie_jest',
      'phr:to_jest',
      'phr:to_sa',
      'phr:na_jaka_literke_zaczyna_sie_to_slowo',
      'phr:polacz_literki',
      'phr:uloz_to_slowo',
      'phr:przeczytaj_i_pokaz_obrazek',
    ]);
    expect(Object.keys(PHRASES)).toEqual([
      ...Object.keys(ENGINE_PHRASES),
      ...Object.keys(SCREEN_PHRASES),
    ]);
  });

  it('writes every key in snake case and every text in NFC', () => {
    const violations = Object.entries(PHRASES).flatMap(([key, text]) => [
      ...(/^phr:[a-z]+(?:_[a-z]+)*$/.test(key) ? [] : [`${key}: key`]),
      ...(text.length > 0 && text === text.normalize('NFC') ? [] : [`${key}: text`]),
    ]);
    expect(violations).toEqual([]);
  });

  it('keeps every phrase text within the G19 rule', () => {
    const violations = Object.entries(PHRASES).flatMap(([key, text]) =>
      phraseTextViolations(text).map((rule) => `${key} "${text}": ${rule}`),
    );
    expect(violations).toEqual([]);
  });

  it.each([
    { text: 'To jest literka M.', rules: ['standalone uppercase letter'] },
    { text: 'Mmm jak miś.', rules: ['letter repeated 3+ times'] },
    { text: 'Y', rules: ['standalone uppercase letter', 'starts with a one-letter word'] },
    { text: 'Znasz już literkę M!', rules: ['standalone uppercase letter'] },
    {
      text: 'A teraz posłuchaj.',
      rules: ['standalone uppercase letter', 'starts with a one-letter word'],
    },
    {
      text: 'I jeszcze raz.',
      rules: ['standalone uppercase letter', 'starts with a one-letter word'],
    },
    { text: 'litera b', rules: ['standalone lowercase letter'] },
    { text: 'Sssuper!', rules: ['letter repeated 3+ times'] },
    { text: 'Ooo!', rules: ['letter repeated 3+ times'] },
  ])('rejects "$text"', ({ text, rules }) => {
    expect(phraseTextViolations(text)).toEqual(rules);
  });

  it.each([
    'Przeczytaj i pokaż obrazek.',
    'Kot i pies.',
    'Idziemy w las.',
    'Brawo!',
    'Świetnie!',
    'Tak, dobrze!',
    'Ułóż to słowo.',
  ])('accepts "%s"', (text) => {
    expect(phraseTextViolations(text)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/content/phrases.test.ts`
Expected: FAIL.

```
 FAIL  tests/content/phrases.test.ts [ tests/content/phrases.test.ts ]
Error: Cannot find module '../../src/content/phrases' imported from …/tests/content/phrases.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

- [ ] **Step 3: Write the phrases**

Create `src/content/phrases.ts`:

```ts
/**
 * Spoken phrases (G19). Prompts are sequences of audio keys; these are the Polish texts behind the
 * `phr:*` keys, turned into audio files by TTS in Etap 3. A phrase never names a letter or
 * imitates a sound: a letter's sound always comes from the parent's recording (`ph:*`).
 * This module imports nothing, so a Node script can read it.
 */
import type { PhraseKey } from './types';

/** Phrase keys the engine puts into prompts (R3 contracts; re-exported by src/engine/prompts.ts). */
export type EnginePhraseKey =
  | 'phr:posluchaj'
  | 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'
  | 'phr:to_jest_literka'
  | 'phr:jak'
  | 'phr:gdzie_jest'
  | 'phr:to_jest'
  | 'phr:to_sa'
  | 'phr:na_jaka_literke_zaczyna_sie_to_slowo'
  | 'phr:polacz_literki'
  | 'phr:uloz_to_slowo'
  | 'phr:przeczytaj_i_pokaz_obrazek';

/** Texts of the engine's phrases, in the order of the R3 phrase table. */
export const ENGINE_PHRASES: Readonly<Record<EnginePhraseKey, string>> = {
  'phr:posluchaj': 'Posłuchaj.',
  'phr:na_jaka_gloske_zaczyna_sie_to_slowo': 'Na jaką głoskę zaczyna się to słowo?',
  'phr:to_jest_literka': 'To jest literka',
  'phr:jak': 'jak',
  'phr:gdzie_jest': 'Gdzie jest',
  'phr:to_jest': 'To jest',
  'phr:to_sa': 'To są',
  'phr:na_jaka_literke_zaczyna_sie_to_slowo': 'Na jaką literkę zaczyna się to słowo?',
  'phr:polacz_literki': 'Połącz literki!',
  'phr:uloz_to_slowo': 'Ułóż to słowo.',
  'phr:przeczytaj_i_pokaz_obrazek': 'Przeczytaj i pokaż obrazek.',
};

/** Phrases that screens play, not the engine (G9: the session cannot go on without audio). */
export const SCREEN_PHRASES: Readonly<Record<PhraseKey, string>> = {
  'phr:popros_rodzica': 'Poproś rodzica o pomoc.',
};

/** Every phrase Etap 3 has to generate. */
export const PHRASES: Readonly<Record<PhraseKey, string>> = {
  ...ENGINE_PHRASES,
  ...SCREEN_PHRASES,
};

/** Each G19 rule as a regular expression; the order is the order of the reported violations. */
const PHRASE_RULES: readonly (readonly [RegExp, string])[] = [
  [/(^|[^\p{L}])\p{Lu}(?=$|[^\p{L}])/u, 'standalone uppercase letter'],
  [/(^|[^\p{L}])(?![aiouwz])\p{Ll}(?=$|[^\p{L}])/u, 'standalone lowercase letter'],
  [/(\p{L})\1\1/iu, 'letter repeated 3+ times'],
  [/^[^\p{L}]*\p{L}(?=$|[^\p{L}])/u, 'starts with a one-letter word'],
];

/**
 * G19 rule for a phrase text: the names of the rules it breaks (empty = OK). TTS reads a lone
 * letter as its name ("M" as "em", "Y" as "igrek") and "Mmm" as "em em em". The one-letter Polish
 * words a, i, o, u, w, z may stand inside a phrase, but a phrase may not start with one.
 */
export function phraseTextViolations(text: string): string[] {
  return PHRASE_RULES.filter(([rule]) => rule.test(text)).map(([, name]) => name);
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/content/phrases.test.ts`
Expected: PASS.

```
 Test Files  1 passed (1)
      Tests  19 passed (19)
```

- [ ] **Step 5: Run the project gate**

Run: `npm run lint && npm run typecheck && npm test`
Expected: lint and typecheck are clean, and then:

```
 Test Files  22 passed (22)
      Tests  218 passed (218)
```

- [ ] **Step 6: Commit**

```bash
git add src/content/phrases.ts tests/content/phrases.test.ts
git commit -m "feat(content): add the engine phrase texts and the G19 text rule"
```

---

### Task 6: Checkpoint – Part A complete

**Files:** none. This task only checks.

- [ ] **Step 1: Run the full check (lint, typecheck, tests, build, size budget)**

Run: `npm run check`
Expected: exit code 0, with these lines among the output:

```
> eslint . && prettier --check .
All matched files use Prettier code style!
> tsc -b
 Test Files  22 passed (22)
      Tests  218 passed (218)
> tsc -b && vite build
✓ built in 777ms
    73.3 KB  assets/index-<hash>.js
   295.4 KB  total gzip, whole package without audio (limit 500 KB)
```

- Build times vary, and so does `<hash>`: the build day and `GITHUB_SHA` are compiled into the bundle (on 2026-12-10, without `GITHUB_SHA`, it was `index-Bl3lHUoC.js`). The sizes do not vary.
- The bundle is unchanged: 73.3 KB and 295.4 KB, as on `bf4231d`; built on the same day, it also has the same name. No app code imports `src/content/*` yet.
- Part A lands first on `bf4231d` in this plan, so these counts are exact at this point. Parts B and C add their own test files later; Task 36 gives the final totals.

- [ ] **Step 2: Check the tree and the history**

```bash
git status --short
git log --oneline -5
git grep -nE "/(Users|private)/" -- src tests
```

Expected:
- `git status --short` prints nothing.
- The log shows the five commits of Tasks 1–5, newest first.
- The `git grep` finds nothing (exit code 1).

---

## Part B – Learning engine (Tasks 7–25)

Part B builds `src/engine` as pure, deterministic TypeScript functions: parameters, seeded RNG, local dates, the G5 Leitner day ledger, the program (steps, unlock gate, brake, weak day, end of the adventure, known letters), word availability and exercise eligibility, distractors, prompts and required audio, the task builder and the session state machine.
- Every module is a pure function of its inputs: the content index (Part A), one `EngineParams` object, the injected audio availability (`AudioAvailability`: `has(key)`, `isRecorded(key)`), the injected day (`YYYY-MM-DD`), epoch-ms time and seeded RNG. Nothing reads `Date.now()`, `Math.random()`, IndexedDB or the audio module, and no function mutates its arguments.
- The session is a serializable state machine (`startSession` → `nextTask` → `answerTask` → … → `sessionRecordOf`). `SessionState` is plain JSON, including the RNG state, so a session resumes after a reload or an app update; `canResume` rejects a state of another version or day.
- The code follows R3's `contracts.ts` and its prototype; the deviations are decided in the table at the top (decisions 1, 8–17 and 33–37).

Before you start:
- Part A (Tasks 1–5) must be committed. Part B imports, and never redefines:
  - `src/content/types.ts`: the content types (`LevelId`, `LetterId`, `SyllableId`, `WordId`, `PhonemeId`, `ItemId`, `ItemKind`, `StepId`, `ImageId`, `AudioKey` and its parts, `PhraseKey`, `LocalDate`, `EpochMs`, `SessionId`, `Box`, `LetterDef`, `SyllableDef`, `WordPart`, `WordDef`, `PhonemeDef`, `StepDef`, `Content`, `ContentIndex`); `src/engine/types.ts` re-exports them.
  - `src/content/index.ts`: `LEVEL_ORDER`, `indexContent(content)` (with `e3CueWords`), `itemKindOf(id)` (throws on an unknown prefix).
  - `src/content/graphemes.ts`: `toGraphemes(text)`, `decodingViolations(text, known)`.
  - `src/content/phrases.ts`: `type EnginePhraseKey`, `ENGINE_PHRASES`, `phraseTextViolations(text)`.
- Part B adds no dependency and does not touch `package.json`, `src/content/strings.pl.ts` (the engine has no UI text) or any UI file.
- The engine tests run on a small hand-made content (`tests/engine/fixtures.ts`, Task 10) with `TODAY = '2027-01-11'`. The real curriculum is exercised by Part C's simulation and property test (Tasks 33–34).
- Every engine test file starts with `// @vitest-environment node`. Run one file with `npx vitest run tests/engine/<name>.test.ts`.

### Rule to test map

Each rule below has at least one test that fails when the rule is removed. Part B's writer checked this by mutation in a verification copy: 81 single-rule mutations of the source, each caught by a named unit test. The rules added after the review of the plan (decisions 15, 17, 27, 33, 37, the extra-session invariant, the G14 picture conflicts and the E4 option count) were checked the same way: each named test failed with its rule removed. Test files without a folder are in `tests/engine/`; `tests/simulation/` is Part C (Tasks 32–34).

| Rule | Code | Test file: test |
|---|---|---|
| D5: all numbers in one object, consistent; the declared departures pinned | `params.ts` | `params.test.ts`: "holds the owner defaults D5 and the G5 intervals", "holds the R3 additions and the departures declared in the plan (decisions 33-36)", "is consistent", "reports …" (12 cases) |
| Option counts: new 2, learning 3, high 4, warm-up, easy and ending tasks 2 (`options.*`), the E4 question included | `taskBuilder.ts` | `taskBuilder.test.ts`: "uses 2 options for a new item and the override for easy tasks", "uses 4 options for a high-box item", "counts the E4 question options like every choice task (high 4, the override)" |
| Resumable seeded RNG | `rng.ts` | `rng.test.ts`: "continues the same sequence from a saved state" |
| Local dates independent of time zone | `dates.ts` | `dates.test.ts`: "adds days across month, leap-day, DST and year boundaries" |
| G5: rise by 1, once a day, first graded answer of a scheduled item | `leitner.ts` | `leitner.test.ts`: "1: five correct answers on the intro day give box 1, due tomorrow", "a later correct answer cannot rise after a first non-correct one", "4: an unscheduled correct answer cannot raise the box …" |
| G5: wrong = start-of-day box - 2, cancels the rise, due tomorrow | `leitner.ts` | `leitner.test.ts`: "2: correct, wrong, wrong on a box-1 day drops once from the start of the day", "a wrong answer after a rise cancels the rise; two wrong answers drop only once" |
| G5: hinted / secondTry keep the box, a due item comes back tomorrow | `leitner.ts` | `leitner.test.ts`: "3: a second try on a due box-4 item keeps the box and makes it due tomorrow", "hinted and secondTry first answers leave the box unchanged" |
| Derived state; mastered = box >= 3 and 2 correct days; `masteredAt` once (G16) | `leitner.ts` | `leitner.test.ts`: "5: reaching box 3 with two correct days masters the item once (G16 sticker)", "6: a parent-known letter rises to 4 but stays learning until a 2nd correct day" |
| Z4 known letters | `leitner.ts`, `program.ts`, `planner.ts` | `leitner.test.ts`: "applyKnownLetters …"; `program.test.ts`: "exempts a parent-known letter until it has 5 graded answers", "starts a parent-known consonant with its syllables only (Z4)"; `planner.test.ts`: "marks engine items introduced today as new, not parent-known letters (Z4)"; `session.test.ts`: "starts step M with its syllables only …" |
| D5 gate (5 first attempts, 80%, 2 days) and R3 bootstrap (3 letters, decision 34) | `program.ts` | `program.test.ts`: "passes with 5 first attempts, 4 correct, on 2 days", "fails with only 4 first attempts", "fails with 3 of 5 correct", "fails with 5 of 5 correct on a single day", "passes as bootstrap …"; `tests/simulation/simulation.test.ts` (the gate re-checked from the attempt log). Only the p = 0.60 rows reach the 2-day condition: with it removed from the engine, the row with the gate at 60% reports 13 violations and p = 0.60 normal 1, while the p = 0.85 rows stay at 0 |
| D5 brake (letters and syllables with a graded answer, decision 35) | `program.ts` | `program.test.ts`: "counts only graded box-0 letters and syllables", "brakes with more than 2 graded items in box 0"; `tests/simulation/simulation.test.ts` |
| G6 weak day; checkpoint after at most 3 + 2 tasks | `program.ts`, `session.ts` | `program.test.ts`: "refuses on a weak day …"; `session.test.ts`: "decides about new material after 3 warm-up and 2 review tasks, even with more items due"; `tests/simulation/simulation.test.ts`: the p = 0.60 row with the gate at 60% and the p = 0.85 rows (with the rule removed: 44, 20 and 17 violations; the two default p = 0.60 rows: 1 and 0, because the gate refuses first) |
| R3 late start | `session.ts` | `session.test.ts`: "starts the step later in the session and moves the checkpoint there", "does not start without the late start rule" |
| D5: at most 1 new step per day; continuation counts | `program.ts` | `program.test.ts`: "refuses a second new-material session on the same day …"; `tests/simulation/simulation.test.ts` |
| D5 extra session = reviews only (G16) | `program.ts`, `candidates.ts` | `program.test.ts`: "refuses an extra session first …"; `candidates.test.ts`: "offers available words never seen; none in an extra session", "takes due phonemes first, then unseen ones; an extra session only reviews"; `session.test.ts`: "reviews only: no new material, no first words, no box moves …"; `invariants.test.ts`: "reports a task after the ending task and new material in an extra session", and `sessionProperty.test.ts`, which plays about a fifth of its sessions as extra sessions. The simulation runs regular sessions only. |
| M6 end of the adventure | `program.ts` | `program.test.ts`: "reports the end of the adventure (M6)", "refuses at the end of the adventure (M6)" |
| Family pacing, closed syllables, no consonant step on its letter alone | `program.ts` | `program.test.ts`: "starts step M with the letter and 3 syllables …", "takes the letter and 2 syllables in a short session", "continues a started family without the gate (3 / 2 syllables)", "introduces 2 closed syllables per session", "never starts a consonant step on its letter alone (missingAudio)" |
| G9: never plan what cannot be played; parent list | `program.ts`, `taskBuilder.ts`, `session.ts` | `program.test.ts`: "stops the family at the first syllable whose E4 cannot be played", "refuses a letter without its recorded phoneme", "missingAudioForNextSteps …"; `taskBuilder.test.ts`: "buildTask: audio (G9)"; `session.test.ts`: "ends at task 0 with needsParent when nothing can be played (G9)" |
| G7 word availability (the day after the last part, decision 36); first words only after a checkpoint without a weak day or the brake (decision 27) | `program.ts`, `candidates.ts` | `program.test.ts`: "makes MAMA available the day after MA was introduced", "makes a word available on the same day with delayDays 0 (literal G7)", "needs every letter and part …", "never returns cue words …"; `session.test.ts`: "introduces first words after a good start", "introduces no first word after a weak start (G6)", "introduces no first word while the brake holds (G6)" |
| G4 exercise mapping (E7 first from word box 2, `words.e7PreferredFromBox`); every reading word has an exercise; G8 E0 side path | `eligibility.ts`, `distractors.ts`, `stats.ts`, `candidates.ts` | `eligibility.test.ts` (12 tests); `taskBuilder.test.ts`: "builds a task for every reading word, E7 for every e7Eligible one (DOM has only E7)"; `stats.test.ts`: "e0Status …"; `candidates.test.ts`: "plans up to 2 E0 tasks in a normal session and 1 in a short one" |
| G8: no valid distractor = not planned | `distractors.ts`, `taskBuilder.ts` | `distractors.test.ts`: "has no distractor for the first vowel"; `taskBuilder.test.ts`: "is not built without a valid distractor"; `session.test.ts`: "introduces A, plays two E0 tasks and ends with noMaterial" |
| §4 never two new at once | `distractors.ts` | `distractors.test.ts`: "offers no new-today option for a new target", "allows one new-today option next to an old target", "uses at most one word introduced today among the three pictures"; `sessionProperty.test.ts` |
| G12 C/G look-alikes | `distractors.ts` | `distractors.test.ts`: "keeps C and G apart while either is learning", "keeps CA and GA apart while either is learning, and allows them when mastered" |
| §5.3 confused partners first in reviews | `stats.ts`, `distractors.ts` | `stats.test.ts`: "confusions …"; `distractors.test.ts`: "puts the confused partner first in reviews (§5.3)" |
| G13 correct position (at most 2 tasks in a row, decision 33); E7 distractors: `options.e7` - 1 of them, distinct pictures and stems, a matching first syllable or grapheme where the curriculum has one (decision 15); G14 picture conflicts | `distractors.ts`, `planner.ts`, `taskBuilder.ts`, `curriculum.ts` | `distractors.test.ts`: "placeCorrect (G13) …" ("puts a 2-option target at either position unless one is blocked"), "chooseE7Distractors (G13) …" ("skips E7 when no available word matches, though one of the curriculum does (LOT)", "takes non-matching pictures when no word of the curriculum matches (EMU)", "never puts two words of a picture conflict in one task (G14)", "returns options.e7 - 1 distractors", "never shows a word with the picture of the target"); `planner.test.ts`: "blockedCorrectIndex (G13, decision 33) …"; `taskBuilder.test.ts`: "never puts the correct answer at the blocked position (G13)"; `tests/content/curriculum.test.ts`: "lists picture conflicts only between E7 words of different stems (RYBA and REKINY, G14)"; `sessionProperty.test.ts` |
| G29 E6 extra tile | `distractors.ts` | `distractors.test.ts`: "chooseExtraTile (G29) …"; `taskBuilder.test.ts`: "adds one extra tile from word box 2 (G29) …" |
| G10 / M5 E4 demo | `prompts.ts` | `prompts.test.ts`: "slides continuant + vowel, plays only the syllable for a stop", "builds a closed syllable from its open part and final letter (M5)" |
| M4 E4 needs recorded syllables | `prompts.ts` | `prompts.test.ts`: "E4: demo syllables recorded only (M4) …"; `taskBuilder.test.ts`: "is not built without the recorded syllable (M4)"; `session.test.ts`: "refuses new syllables without their recordings …" |
| G19 prompts are audio keys with G19-safe phrase texts | `prompts.ts` (+ Part A) | `prompts.test.ts`: "puts only phrase keys that have a text in ENGINE_PHRASES into prompts" |
| 13.7 required audio per task | `prompts.ts` | `prompts.test.ts`: "requiredAudio (13.7) …" |
| SPEC §5.1 warm-up, easy and ending tasks; the session ends with an easy task whenever one can be built (decision 37) | `planner.ts`, `session.ts` | `planner.test.ts`: "planWarmup …", "planEasy …" ("lets the ending task go one appearance over the cap when nothing else qualifies", "lets the ending task follow its item after 1 other task when nothing else qualifies"); `session.test.ts`: "warms up with 3 tasks of 2 options, mastered items first", "ends with an easy task when the material runs out (SPEC §5.1)"; `sessionProperty.test.ts` (no task after the ending task; no session that ends without an ending task `planEnding` could have built) |
| §6.6 block: intro order, practice, cut, at most 2 in a row; first consonant day demo-only | `block.ts`, `candidates.ts` | `block.test.ts`; `candidates.test.ts`: "blockTask (§6.6) …"; `session.test.ts`: "the first consonant day …" |
| G15 appearances <= 3 (5 new), spacing >= 2 (the ending task: one appearance more and spacing >= 1 when nothing else qualifies, decision 37) | `planner.ts` | `planner.test.ts`: "canAppear (G15) …"; `session.test.ts`: "keeps appearances, spacing and the task count within the limits"; `sessionProperty.test.ts` |
| G15 errors: secondTry +1, wrong +2, out at 2 (never offered again), easy next; box-0 requeue | `sessionAnswer.ts`, `planner.ts`, `session.ts` | `sessionAnswer.test.ts`: "answerTask: in-session errors (G15) …"; `planner.test.ts`: "never offers an item removed from the session (G15)"; `session.test.ts`: "removes an item after a wrong answer and makes the next task easy", "asks a box-0 item again after at least 2 other tasks" |
| G15 review mix 2 learning : 1 high | `candidates.ts` | `candidates.test.ts`: "interleaves 2 learning items (lowest box first) with 1 high item (most overdue first)" |
| G27 at most 4 practice types (soft); no 4th same exercise in a row | `planner.ts` | `planner.test.ts`: "prefers the practice types in use once 4 are used (G27, soft)", "defers a 4th task of the same exercise in a row …" |
| G25 time: limit, ending task 45 s before, last slot | `session.ts` | `session.test.ts`: "nextTask: time (G25) …" |
| G16 / G25 today's session | `sessionStart.ts` | `sessionStart.test.ts`: "sessionForToday (G16, G25) …" |
| Resume after a reload or an app update | `sessionStart.ts`, `session.ts` | `sessionStart.test.ts`: "canResume …"; `session.test.ts`: "returns the pending task again without advancing the RNG", "continues identically after a JSON round trip between tasks" |
| Session record (§11.6) | `sessionAnswer.ts` | `sessionAnswer.test.ts`: "sessionRecordOf (§11.6) …" |
| `AttemptLog`: one entry per attempt, the key of the attempts store (decision 17) | `sessionAnswer.ts` | `sessionAnswer.test.ts`: "throws when two attempts share an attemptNo (one entry per attempt)" |
| 13.4 every displayed grapheme introduced (G1/G2) | whole engine | `sessionProperty.test.ts`; `tests/simulation/decodable.property.test.ts`; `tests/simulation/simulation.test.ts` |
| UWAGI "Etap 2, symulacja 30 dni": vowels, M and L started by day 30 in >= 95/100 runs at p = 0.85; the 60% rule at p = 0.60 (the row with the gate at 60%) | whole engine | `tests/simulation/simulation.test.ts` |

### Task 7: Engine types and the parameter object

**Files:**
- Create: `src/engine/types.ts`
- Create: `src/engine/params.ts`
- Test: `tests/engine/params.test.ts`

`src/engine/types.ts` is the engine data model of research R3 (contracts §3-7): parameters,
progress, attempts, the new-material decision, session records, tasks, answers and the
serializable session state. It is type-only and re-exports the content types of Part A, so every
engine module imports types from `./types`. It also holds the module interfaces the contract
placed next to their modules (`StepStatus`, `ProgramStatus`, `CheckpointInput`, `PlanningView`,
`OptionRequest`, `BuildRequest`) plus `StartDecision` and `BlockEntry`.

`src/engine/params.ts` holds every number of the engine in one object (D5), with the owner
defaults, and `paramsProblems`, which lists parameter combinations under which a rule could
never fire or the program would deadlock. The 30-day simulation (Task 33) checks these numbers.
Three names differ from R3's contracts (decision 6): `BuildRequest.blockedCorrectIndex` replaces
`previousCorrectIndex` and `session.maxSamePositionInRow` is new (decision 33), and
`words.e7PreferredFromBox` is new (decision 16). `params.test.ts` pins the departures the plan
declares (decisions 33–36), so changing one of them is a visible decision.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/params.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_PARAMS, paramsProblems } from '../../src/engine/params';
import type { EngineParams } from '../../src/engine/types';

const d = DEFAULT_ENGINE_PARAMS;

describe('DEFAULT_ENGINE_PARAMS', () => {
  it('holds the owner defaults D5 and the G5 intervals', () => {
    expect(d.pacing.maxNewStepsPerDay).toBe(1);
    expect(d.unlock).toMatchObject({
      window: 5,
      minFirstAttempts: 5,
      minAccuracy: 0.8,
      minCorrectDays: 2,
    });
    expect(d.brake.maxBox0Items).toBe(2);
    expect(d.weakDay).toEqual({ reviewsBeforeCheckpoint: 2, minAnswers: 5, minAccuracy: 0.6 });
    expect(d.leitner).toMatchObject({ intervalDays: [0, 1, 2, 4, 7, 14], up: 1, down: 2 });
    expect(d.session.length).toEqual({ short: 12, normal: 20 });
    expect(d.session.timeLimitMs).toEqual({ short: 360_000, normal: 600_000 });
  });

  it('holds the R3 additions and the departures declared in the plan (decisions 33-36)', () => {
    expect(d.unlock.bootstrapLetters).toBe(3);
    expect(d.brake.kinds).toEqual(['letter', 'syllable']);
    expect(d.words).toMatchObject({ delayDays: 1, e7PreferredFromBox: 2 });
    expect(d.session.maxSamePositionInRow).toBe(2);
    expect(d.options.e7).toBe(3);
  });

  it('is consistent', () => {
    expect(paramsProblems(d)).toEqual([]);
  });
});

describe('paramsProblems', () => {
  const cases: [string, EngineParams][] = [
    [
      'leitner.intervalDays',
      { ...d, leitner: { ...d.leitner, intervalDays: [0, 2, 1, 4, 7, 14] } },
    ],
    ['options must satisfy', { ...d, options: { ...d.options, learning: 5 } }],
    ['options.easy', { ...d, options: { ...d.options, easy: 1 } }],
    ['options.e7', { ...d, options: { ...d.options, e7: 5 } }],
    ['e7MinMatchingDistractors', { ...d, words: { ...d.words, e7MinMatchingDistractors: 3 } }],
    ['maxSamePositionInRow', { ...d, session: { ...d.session, maxSamePositionInRow: 0 } }],
    ['maxAppearancesNew', { ...d, session: { ...d.session, maxAppearancesNew: 3 } }],
    ['e0.doneMinAnswers', { ...d, e0: { ...d.e0, doneMinAnswers: 5 } }],
    [
      'lateStartMinSlots.short',
      { ...d, unlock: { ...d.unlock, lateStartMinSlots: { short: 2, normal: 7 } } },
    ],
    ['weak-day rule', { ...d, session: { ...d.session, warmupTasks: 2 } }],
    ['bootstrapLetters', { ...d, unlock: { ...d.unlock, bootstrapLetters: 1 } }],
    ['minFirstAttempts above', { ...d, unlock: { ...d.unlock, window: 4 } }],
  ];

  it.each(cases)('reports %s', (fragment, params) => {
    const problems = paramsProblems(params);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(fragment);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/params.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/params.test.ts` with `Error: Cannot find module '../../src/engine/params' imported from …/tests/engine/params.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/types.ts`:

```ts
/**
 * Engine data model and module interfaces (Etap 2, research R3 contracts §3–7).
 * Type-only: no runtime code. Content types come from src/content/types.ts and are re-exported
 * so engine modules import everything from './types'.
 *
 * Conventions: displayed text is UPPERCASE Polish in Unicode NFC; dates are local calendar days
 * "YYYY-MM-DD" injected by the caller ("today"); time is injected epoch ms; randomness only through
 * an injected seeded Rng. Engine functions never read Date.now(), Math.random(), IndexedDB or the
 * audio module, and never mutate their arguments.
 */
import type {
  AudioKey,
  Box,
  ContentIndex,
  EpochMs,
  ImageId,
  ItemId,
  ItemKind,
  LetterId,
  LevelId,
  LocalDate,
  SessionId,
  StepDef,
  StepId,
  SyllableId,
  WordId,
} from '../content/types';

export type {
  AudioKey,
  Box,
  Content,
  ContentIndex,
  EpochMs,
  ImageId,
  ItemId,
  ItemKind,
  LetterDef,
  LetterId,
  LevelId,
  LocalDate,
  PhonemeAudioKey,
  PhonemeDef,
  PhonemeId,
  PhraseKey,
  SessionId,
  SfxKey,
  StepDef,
  StepId,
  SyllableAudioKey,
  SyllableDef,
  SyllableId,
  WordAudioKey,
  WordDef,
  WordId,
  WordPart,
} from '../content/types';

/* ---------------------------------------------------------------- 3. Parameters (D5: one object) */

export type SessionLength = 'short' | 'normal';
export type SessionKind = 'regular' | 'extra';
export type PerLength<T> = Readonly<Record<SessionLength, T>>;

export interface EngineParams {
  leitner: {
    /** Days until due per box; index = box. Box 0 = "same session" (stored due = tomorrow). */
    intervalDays: readonly [number, number, number, number, number, number];
    /** Box change of the decisive answer: +up when correct. */
    up: number;
    /** A wrong answer sets box = max(0, dayStartBox - down) (at most one drop per day). */
    down: number;
    /** dueDate after a day with a wrong answer: today + this. */
    afterWrongDueDays: number;
    /** dueDate when a due item gets a hinted / second-try answer: today + this. */
    retryDueDays: number;
  };
  mastery: { minBox: Box; minCorrectDays: number };
  unlock: {
    /** First attempts considered: the last `window` ones. */
    window: number;
    /** ...of which at least this many must exist. */
    minFirstAttempts: number;
    minAccuracy: number;
    minCorrectDays: number;
    /** Gate passes while fewer letters than this are introduced (nothing is gradable yet). */
    bootstrapLetters: number;
    /** Re-check a gate-only refusal before later tasks of the same session (late start). */
    lateStart: boolean;
    /** Late start only while at least this many task slots remain (incl. the ending task). */
    lateStartMinSlots: PerLength<number>;
  };
  brake: { maxBox0Items: number; kinds: readonly ItemKind[] };
  weakDay: { reviewsBeforeCheckpoint: number; minAnswers: number; minAccuracy: number };
  pacing: {
    maxNewStepsPerDay: number;
    /** Family syllables introduced in the session that starts a consonant step. */
    familyFirstSession: PerLength<number>;
    /** Family syllables introduced per later session (continuation, not a new step). */
    familyLaterSession: PerLength<number>;
    /** Closed-syllable step: syllables per session. */
    closedPerSession: PerLength<number>;
    /** Practice tasks per new item after its intro, by item kind (cap: session.maxAppearancesNew - 1). */
    practice: { vowel: number; consonant: number; syllable: number };
    /** Cap on intro + practice tasks of new items in one session. */
    blockMaxTasks: PerLength<number>;
    /** No new step / continuation when fewer task slots than this remain (incl. the ending task). */
    minSlotsForNewStep: number;
  };
  session: {
    length: PerLength<number>;
    /** G25 active (visible) time limit. */
    timeLimitMs: PerLength<number>;
    /** From limit - endingLeadMs on, the next task is the easy ending task. */
    endingLeadMs: number;
    warmupTasks: number;
    maxAppearances: number;
    maxAppearancesNew: number;
    /** Minimum number of other tasks between two appearances of one item. */
    minGap: number;
    /** Errors (wrong taps) on one item after which it leaves the session. */
    maxErrorsPerItem: number;
    /** Soft: avoid a 4th task of one exercise type in a row. */
    maxSameExerciseInRow: number;
    /** G13 (decision 33): the correct answer at one position in at most this many tasks in a row. */
    maxSamePositionInRow: number;
    /** New-block tasks in a row before a review is inserted (when one is available). */
    maxNewInRow: number;
    /**
     * G27 (soft): once this many practice types (E2-E6) are used in the session, an item's
     * exercise is chosen among the used types when it has one. E1, E0 and E7 are not counted
     * and never deferred.
     */
    maxExerciseTypes: number;
    /** Due reviews: this many learning picks (box <= 2) per high-box pick (box >= 3). */
    reviewMix: { learning: number; high: number };
    confusionWindowDays: number;
    /** First appearances of words per session. */
    maxFirstWords: PerLength<number>;
  };
  options: { newItem: number; learning: number; high: number; easy: number; e7: number };
  e0: {
    tasksPerSession: PerLength<number>;
    /** Side path done when the last `doneSessions` sessions with E0 reach `doneAccuracy` together. */
    doneSessions: number;
    doneAccuracy: number;
    /** ...over at least this many E0 answers (must be <= doneSessions * tasksPerSession.short). */
    doneMinAnswers: number;
    /** E0 options: 2 below this box, 3 from it. */
    threeOptionsFromBox: Box;
  };
  words: {
    /** A word becomes available this many days after its last part was introduced. */
    delayDays: number;
    /** E6 gets one extra (wrong) syllable tile from this word box on (G29). */
    e6ExtraTileFromBox: Box;
    /** E7 comes before E6 from this word box on; below it E7 is the second choice. */
    e7PreferredFromBox: Box;
    /**
     * E7: at least this many of the options.e7 - 1 distractors share the target's first grapheme
     * or syllable (G13), when some other e7Eligible word of the curriculum does.
     */
    e7MinMatchingDistractors: number;
    /** E7 needs at least this many available e7Eligible words with distinct pictures. */
    e7MinWords: number;
  };
  /** E1: the child touches the letter this many times (SPEC §4). */
  exercises: { e1Touches: number };
  known: { initialBox: Box };
  audio: { e4NeedsRecordedSyllable: boolean };
}

/* ---------------------------------------------------------------- 4. Persisted data model */

/** "Correct" here = first attempt right without a hint (grade "correct"). */
export interface FirstAttempt {
  date: LocalDate;
  correct: boolean;
}

/** Leitner bookkeeping for the latest day with a graded answer (G5). */
export interface DayLedger {
  date: LocalDate;
  /** Box before that day's first graded answer. */
  startBox: Box;
  /** Graded answers that day. */
  graded: number;
  rose: boolean;
  dropped: boolean;
}

/** One record per introduced item. `state` is NOT stored: itemState() derives it (G5). */
export interface ItemProgress {
  id: ItemId;
  kind: ItemKind;
  box: Box;
  dueDate: LocalDate;
  introducedAt: LocalDate;
  /** "parent" = knownLetters (Z4) applied by the parent. */
  introducedBy: 'engine' | 'parent';
  /** Unique days with a "correct" graded answer, ascending. */
  correctDays: readonly LocalDate[];
  /** Last unlock.window first attempts, oldest first. */
  recent: readonly FirstAttempt[];
  gradedCount: number;
  day: DayLedger | null;
  /** First day the derived state became "mastered"; never cleared (G16 sticker). */
  masteredAt: LocalDate | null;
}

export type ProgressMap = Readonly<Partial<Record<ItemId, ItemProgress>>>;
export type ItemState = 'new' | 'learning' | 'mastered';

export type ExerciseId =
  | 'E0_FIRST_SOUND_PIC'
  | 'E1_INTRO_LETTER'
  | 'E2_FIND_LETTER'
  | 'E3_FIRST_LETTER'
  | 'E4_BLEND'
  | 'E5_FIND_SYLLABLE'
  | 'E6_BUILD_WORD'
  | 'E7_READ_MATCH';

/**
 * One attempt of the child (SPEC §8 AttemptLog, amended): at most one entry per task and
 * attemptNo, the key of the attempts store. A choice task logs the tap; E6 logs the slot that
 * decided the attempt: the first slot holding a wrong tile, or the first slot when all are right.
 */
export interface AttemptLog {
  at: EpochMs;
  date: LocalDate;
  sessionId: SessionId;
  taskIndex: number;
  exercise: ExerciseId;
  target: ItemId;
  /** E6: the syllable expected in the slot; confusion pairs use (expected ?? target, chosen). */
  expected: ItemId | null;
  chosen: ItemId;
  options: readonly ItemId[];
  correct: boolean;
  attemptNo: 1 | 2;
  hintUsed: boolean;
  responseMs: number;
  /** Copied from the task: due today (or new) when planned (Leitner rule G5). */
  scheduled: boolean;
}

export type NewMaterialRefusal =
  | 'extraSession'
  | 'alreadyToday'
  | 'adventureComplete'
  | 'brake'
  | 'weakDay'
  | 'gate'
  | 'missingAudio'
  | 'noRoom';

export type NewMaterialDecision =
  | { kind: 'newStep'; step: StepId; items: readonly ItemId[] }
  | { kind: 'continueStep'; step: StepId; items: readonly ItemId[] }
  | { kind: 'none'; reason: NewMaterialRefusal };

export type StartDecision = Extract<NewMaterialDecision, { kind: 'newStep' | 'continueStep' }>;

export interface GateItemReport {
  id: ItemId;
  firstAttempts: number;
  accuracy: number;
  correctDays: number;
  pass: boolean;
}

export interface GateReport {
  /** null before the first step (bootstrap). */
  level: LevelId | null;
  passed: boolean;
  bootstrap: boolean;
  items: readonly GateItemReport[];
}

export interface CheckpointResult {
  /** Index of the first task planned after the checkpoint. */
  atTaskIndex: number;
  answers: number;
  correct: number;
  weakDay: boolean;
  box0Items: number;
  gate: GateReport;
  decision: NewMaterialDecision;
}

export type SessionEndReason = 'complete' | 'timeLimit' | 'noMaterial' | 'needsParent';

export interface SessionRecord {
  id: SessionId;
  date: LocalDate;
  kind: SessionKind;
  length: SessionLength;
  startedAt: EpochMs;
  /** null while unfinished; a session counts as done only with endedAt (G25). */
  endedAt: EpochMs | null;
  endReason: SessionEndReason | null;
  tasks: number;
  graded: number;
  correct: number;
  /** Step started in this session (counts against maxNewStepsPerDay). */
  newStep: StepId | null;
  /** Step whose family continued in this session (not a new step). */
  continuedStep: StepId | null;
  /** Items introduced in this session (letters, syllables, first words, phonemes). */
  introduced: readonly ItemId[];
  e0: { total: number; correct: number };
  checkpoint: CheckpointResult | null;
  /** Items whose masteredAt was set in this session (letter stickers, Etap 6). */
  mastered: readonly ItemId[];
}

/** Engine-relevant subset of Settings (SPEC §8 + G16). */
export interface EngineSettings {
  sessionLength: SessionLength;
  knownLetters: readonly LetterId[];
  /** G16: replaces extraSessionToday; an extra session is allowed only when this equals today. */
  extraSessionDate: LocalDate | null;
}

/* ---------------------------------------------------------------- 5. Tasks */

export interface AudioNeed {
  key: AudioKey;
  /** Only a parent recording will do (every ph:*, and E4 demo syllables under M4). */
  recordedOnly: boolean;
}

/** Injected: what can be played right now (Etap 3 implements it over recordings + bundled files). */
export interface AudioAvailability {
  has(key: AudioKey): boolean;
  isRecorded(key: AudioKey): boolean;
}

export interface TaskOption {
  item: ItemId;
  /** Text on the tile (null for E0 sound buttons and E7 pictures). */
  text: string | null;
  image: ImageId | null;
  /** Sound of the option when it must be playable (E0 buttons, E6 tiles); otherwise null. */
  audio: AudioKey | null;
}

/** Why the task is in the session (also drives Leitner "scheduled" and tests). */
export type TaskSource =
  | 'warmup'
  | 'review'
  | 'requeue'
  | 'new'
  | 'e0'
  | 'consolidate'
  | 'firstWord'
  | 'confused'
  | 'fill'
  | 'easy'
  | 'ending';

export interface TaskBase {
  /** `${sessionId}#${index}`. */
  id: string;
  index: number;
  exercise: ExerciseId;
  /** Item whose progress the answer updates (G16 table); E1: the letter being introduced. */
  target: ItemId;
  /** false for E1 and for an E4 without a question; such tasks never change a box. */
  graded: boolean;
  /** Target introduced today (this task or earlier today). */
  isNew: boolean;
  /** The item this task introduces (E1, first E4 of a syllable, first word / phoneme task), else null. */
  introduces: ItemId | null;
  /** Step whose new material this task belongs to (new-step block), else null. */
  step: StepId | null;
  /** Leitner: target due today (dueDate <= today) or new when the session started. */
  scheduled: boolean;
  source: TaskSource;
  /** Spoken automatically when the task appears. */
  prompt: readonly AudioKey[];
  /** Every key the task needs (prompt, target, options that sound, demo, hint, reward). */
  requiredAudio: readonly AudioNeed[];
  /** Every string shown to the child (13.4 invariant). */
  display: readonly string[];
}

export interface ChoiceFields {
  options: readonly TaskOption[];
  correctIndex: number;
}

export interface E0Task extends TaskBase, ChoiceFields {
  exercise: 'E0_FIRST_SOUND_PIC';
  cueWord: WordId;
  image: ImageId;
}

export interface E1Task extends TaskBase {
  exercise: 'E1_INTRO_LETTER';
  letter: LetterId;
  glyph: string;
  cueWord: WordId | null;
  image: ImageId | null;
  /** The child touches the letter this many times (each plays the phoneme). */
  touches: number;
}

export interface E2Task extends TaskBase, ChoiceFields {
  exercise: 'E2_FIND_LETTER';
}

export interface E3Task extends TaskBase, ChoiceFields {
  exercise: 'E3_FIRST_LETTER';
  cueWord: WordId;
  image: ImageId;
}

export interface E4Question extends ChoiceFields {
  prompt: readonly AudioKey[];
}

export interface E4Task extends TaskBase {
  exercise: 'E4_BLEND';
  parts: readonly [TaskOption, TaskOption];
  /** Played on the arrow tap: e.g. [ph:m, ph:a, syl:ma]; stops (G10): [syl:ta]. */
  demo: readonly AudioKey[];
  /** "Gdzie jest MA?"; null when no valid distractor exists (then graded = false). */
  question: E4Question | null;
}

export interface E5Task extends TaskBase, ChoiceFields {
  exercise: 'E5_FIND_SYLLABLE';
}

export interface E6Task extends TaskBase {
  exercise: 'E6_BUILD_WORD';
  image: ImageId;
  /** Shuffled tiles: the word's parts (repeats as separate tiles) + optional extra tile. */
  tiles: readonly TaskOption[];
  /** Tile index for each slot, left to right. */
  solution: readonly number[];
}

export interface E7Task extends TaskBase, ChoiceFields {
  exercise: 'E7_READ_MATCH';
  /** The word shown (no word audio before the answer). */
  text: string;
  /** Hint button: the word's parts read one by one. Using it grades the task "hinted". */
  hint: readonly AudioKey[];
  /** Played after the correct picture is chosen. */
  reward: readonly AudioKey[];
}

export type Task = E0Task | E1Task | E2Task | E3Task | E4Task | E5Task | E6Task | E7Task;

/* ---------------------------------------------------------------- 6. Answers, session state, I/O */

/**
 * Task-level outcome the UI reports (one per task):
 * correct = first attempt right, no hint; hinted = right after a hint (E7 button or idle highlight);
 * secondTry = first attempt wrong, second right; wrong = both attempts wrong; ungraded = E1 / demo-only E4.
 */
export type TaskGrade = 'correct' | 'hinted' | 'secondTry' | 'wrong';
export type TaskAnswer = TaskGrade | 'ungraded';

export interface TaskResult {
  taskId: string;
  answer: TaskAnswer;
  /** 0 entries for ungraded tasks, 1-2 otherwise. */
  attempts: readonly AttemptLog[];
  at: EpochMs;
}

export interface Rng {
  /** Uniform float in [0, 1); advances the state. */
  next(): number;
  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Serializable state; createRng(rng.state()) continues the same sequence. */
  state(): number;
}

/** Static inputs of every engine call (not stored in SessionState). */
export interface EngineContext {
  index: ContentIndex;
  params: EngineParams;
  audio: AudioAvailability;
}

export interface SessionStartInput {
  id: SessionId;
  kind: SessionKind;
  today: LocalDate;
  now: EpochMs;
  seed: number;
  length: SessionLength;
  progress: ProgressMap;
  /** At least the last session.confusionWindowDays days. */
  attempts: readonly AttemptLog[];
  /** At least today's sessions and the last e0.doneSessions sessions that had E0 tasks. */
  sessions: readonly SessionRecord[];
}

export interface SessionTaskEntry {
  task: Task;
  result: TaskResult | null;
}

export interface BlockEntry {
  item: ItemId;
  intro: boolean;
}

/** New-step block planned at the checkpoint. */
export interface NewBlock {
  decision: StartDecision;
  /** Planned appearances in preference order; consumed as they are scheduled. */
  queue: readonly BlockEntry[];
}

/** Serializable (JSON) - persisted after every answer so an interrupted session resumes the same day. */
export interface SessionState {
  version: 1;
  id: SessionId;
  kind: SessionKind;
  date: LocalDate;
  length: SessionLength;
  startedAt: EpochMs;
  rngState: number;
  /** Working copy, updated by answerTask. */
  progress: ProgressMap;
  /** Input history + this session's attempts. */
  attempts: readonly AttemptLog[];
  /** Sessions before this one (input). */
  sessions: readonly SessionRecord[];
  /** Items due (or new) at session start: their answers may raise the box. */
  scheduledAtStart: readonly ItemId[];
  tasks: readonly SessionTaskEntry[];
  /** Wrong taps per item in this session. */
  errors: Readonly<Partial<Record<ItemId, number>>>;
  /** Left the session after maxErrorsPerItem errors (back tomorrow). */
  removed: readonly ItemId[];
  /** Box-0 items to ask again later in this session ("box 0 = same session"). */
  requeue: readonly ItemId[];
  /** Items whose masteredAt was set by an answer in this session (SessionRecord.mastered). */
  masteredInSession: readonly ItemId[];
  forceEasy: boolean;
  warmupTarget: number;
  checkpoint: CheckpointResult | null;
  block: NewBlock | null;
  /** Set when a gate-only refusal may still turn into a late start. */
  lateStartPending: boolean;
  end: { reason: SessionEndReason } | null;
}

export interface SessionClock {
  /** Active (visible) session time so far (G25), measured by the UI. */
  activeMs: number;
}

export type NextTaskResult =
  | { state: SessionState; kind: 'task'; task: Task }
  | { state: SessionState; kind: 'end'; reason: SessionEndReason };

export type EngineEvent =
  | { type: 'introduced'; item: ItemId; step: StepId | null }
  | { type: 'mastered'; item: ItemId }
  | { type: 'leftSession'; item: ItemId }
  | { type: 'boxChanged'; item: ItemId; from: Box; to: Box };

export interface AnswerResult {
  state: SessionState;
  /** Progress records to persist now (introduced or changed by this answer). */
  changed: readonly ItemProgress[];
  /** Attempts to append to the log. */
  logged: readonly AttemptLog[];
  events: readonly EngineEvent[];
}

/* ---------------------------------------------------------------- 7. Module interfaces */

export interface StepStatus {
  step: StepDef;
  /** Letter (if any) and every family syllable introduced. */
  complete: boolean;
  /** Vowel: letter introduced; consonant / closed: at least one family syllable introduced. */
  started: boolean;
  introducedSyllables: readonly SyllableId[];
}

export interface ProgramStatus {
  steps: readonly StepStatus[];
  /** First incomplete step, null at the end of the adventure (M6). */
  nextStep: StepStatus | null;
  /** nextStep is started: its remaining family continues (no gate, not a new step). */
  continuation: boolean;
  /** Level of the last started step; null before the first step. */
  currentLevel: LevelId | null;
  adventureComplete: boolean;
}

export interface CheckpointInput {
  index: ContentIndex;
  params: EngineParams;
  audio: AudioAvailability;
  kind: SessionKind;
  length: SessionLength;
  today: LocalDate;
  progress: ProgressMap;
  /** Sessions earlier today. */
  todaySessions: readonly SessionRecord[];
  answers: number;
  correct: number;
  /** Task slots left in this session, including the ending task. */
  slotsLeft: number;
  atTaskIndex: number;
}

export interface PlanningView {
  index: ContentIndex;
  params: EngineParams;
  audio: AudioAvailability;
  today: LocalDate;
  progress: ProgressMap;
  /** Items introduced today (never two of them among one task's options). */
  newToday: ReadonlySet<ItemId>;
  confusions: ReadonlyMap<ItemId, ReadonlyMap<ItemId, number>>;
  e0Done: boolean;
}

export interface OptionRequest {
  target: ItemId;
  /**
   * No option may be introduced today: true when the target is new today or introduced by this
   * very task, and for warm-up / easy / ending tasks (SPEC §5.1: success at the start, easy end).
   */
  noNewOptions: boolean;
  /** Total options wanted including the target (2-4); fewer when not enough valid candidates. */
  count: number;
  /** Prefer confused partners (reviews only: never for a new target, warm-up, easy or ending task). */
  preferConfused: boolean;
  /** Items that must not appear (e.g. removed from the session). */
  exclude: ReadonlySet<ItemId>;
}

export interface BuildRequest {
  item: ItemId;
  exercise: ExerciseId;
  source: TaskSource;
  index: number;
  sessionId: SessionId;
  scheduled: boolean;
  isNew: boolean;
  introduces: ItemId | null;
  step: StepId | null;
  /** Override of the option count (easy / ending tasks use options.easy). */
  optionCount: number | null;
  /** G13: the position the correct answer must not take (see blockedCorrectIndex), or null. */
  blockedCorrectIndex: number | null;
  exclude: ReadonlySet<ItemId>;
}
```

Create `src/engine/params.ts`:

```ts
import type { EngineParams } from './types';

/**
 * Every tunable number of the engine (D5: one object, checked by the 30-day simulation).
 * Owner defaults (easy to change): D4 uppercase only; D5 one new step per day, unlock at
 * >= 80% of the last 5 first attempts with correct answers on >= 2 days, brake at > 2 items in
 * box 0, extra session = reviews only; G5 Leitner day ledger. R3 additions are marked.
 */
export const DEFAULT_ENGINE_PARAMS: EngineParams = {
  leitner: {
    intervalDays: [0, 1, 2, 4, 7, 14],
    up: 1,
    down: 2,
    afterWrongDueDays: 1,
    retryDueDays: 1,
  },
  mastery: { minBox: 3, minCorrectDays: 2 },
  unlock: {
    window: 5, // D5 "last (at least 5)" first attempts; SPEC §5.2 said 10
    minFirstAttempts: 5,
    minAccuracy: 0.8,
    minCorrectDays: 2,
    bootstrapLetters: 3, // R3: no gate before the 3rd letter, so A, U, I start freely (decision 34)
    lateStart: true, // R3: re-check a gate-only refusal later in the same session
    lateStartMinSlots: { short: 5, normal: 7 },
  },
  brake: { maxBox0Items: 2, kinds: ['letter', 'syllable'] }, // R3: words not counted (decision 35)
  weakDay: { reviewsBeforeCheckpoint: 2, minAnswers: 5, minAccuracy: 0.6 },
  pacing: {
    maxNewStepsPerDay: 1, // counts new AND continued steps
    familyFirstSession: { short: 2, normal: 3 },
    familyLaterSession: { short: 2, normal: 3 },
    closedPerSession: { short: 2, normal: 2 },
    practice: { vowel: 3, consonant: 2, syllable: 2 },
    blockMaxTasks: { short: 6, normal: 10 },
    minSlotsForNewStep: 3,
  },
  session: {
    length: { short: 12, normal: 20 },
    timeLimitMs: { short: 6 * 60_000, normal: 10 * 60_000 },
    endingLeadMs: 45_000,
    warmupTasks: 3,
    maxAppearances: 3,
    maxAppearancesNew: 5,
    minGap: 2,
    maxErrorsPerItem: 2,
    maxSameExerciseInRow: 3,
    maxSamePositionInRow: 2, // decision 33: G13 literally (1) makes 2-option tasks alternate
    maxNewInRow: 2,
    maxExerciseTypes: 4,
    reviewMix: { learning: 2, high: 1 },
    confusionWindowDays: 14,
    maxFirstWords: { short: 1, normal: 2 },
  },
  options: { newItem: 2, learning: 3, high: 4, easy: 2, e7: 3 },
  e0: {
    tasksPerSession: { short: 1, normal: 2 },
    doneSessions: 3,
    doneAccuracy: 0.8,
    doneMinAnswers: 3,
    threeOptionsFromBox: 2,
  },
  words: {
    delayDays: 1, // R3: words come the day after their last part (G7 literally: 0; decision 36)
    e6ExtraTileFromBox: 2,
    e7PreferredFromBox: 2,
    e7MinMatchingDistractors: 1,
    e7MinWords: 3,
  },
  exercises: { e1Touches: 3 },
  known: { initialBox: 3 },
  audio: { e4NeedsRecordedSyllable: true },
};

/**
 * Consistency rules between parameters. Each returned message names a combination under which
 * a rule of the engine could never fire (or would deadlock). Empty = consistent.
 */
export function paramsProblems(p: EngineParams): string[] {
  const problems: string[] = [];
  const days = p.leitner.intervalDays;
  if (days[0] !== 0 || days.some((d, i) => i > 0 && d < (days[i - 1] ?? 0))) {
    problems.push('leitner.intervalDays must start at 0 and never decrease');
  }
  const o = p.options;
  if (!(2 <= o.newItem && o.newItem <= o.learning && o.learning <= o.high && o.high <= 4)) {
    problems.push('options must satisfy 2 <= newItem <= learning <= high <= 4');
  }
  if (o.easy < 2) problems.push('options.easy must be at least 2');
  if (o.e7 < 2 || o.e7 > 4) problems.push('options.e7 must lie between 2 and 4');
  if (p.words.e7MinMatchingDistractors > o.e7 - 1) {
    problems.push('words.e7MinMatchingDistractors above the E7 distractors (options.e7 - 1)');
  }
  if (p.session.maxSamePositionInRow < 1) {
    problems.push('session.maxSamePositionInRow must be at least 1');
  }
  const practice = p.pacing.practice;
  if (
    p.session.maxAppearancesNew <
    1 + Math.max(practice.vowel, practice.consonant, practice.syllable)
  ) {
    problems.push('session.maxAppearancesNew must leave room for the intro and every practice');
  }
  if (p.e0.doneMinAnswers > p.e0.doneSessions * p.e0.tasksPerSession.short) {
    problems.push('e0.doneMinAnswers is unreachable in short sessions');
  }
  for (const length of ['short', 'normal'] as const) {
    const slots = p.unlock.lateStartMinSlots[length];
    if (slots < p.pacing.minSlotsForNewStep || slots > p.session.length[length]) {
      problems.push(
        `unlock.lateStartMinSlots.${length} must lie between minSlotsForNewStep and the session length`,
      );
    }
  }
  if (p.session.warmupTasks + p.weakDay.reviewsBeforeCheckpoint < p.weakDay.minAnswers) {
    problems.push('the weak-day rule can never apply: too few answers before the checkpoint');
  }
  if (p.unlock.bootstrapLetters < 2) {
    problems.push('unlock.bootstrapLetters below 2 deadlocks the program after the first letter');
  }
  if (p.unlock.minFirstAttempts > p.unlock.window) {
    problems.push('unlock.minFirstAttempts above unlock.window: the gate can never pass');
  }
  return problems;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/params.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  15 passed (15)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/types.ts src/engine/params.ts tests/engine/params.test.ts
git commit -m "feat(engine): add engine types and the parameter object"
```


### Task 8: Seeded RNG

**Files:**
- Create: `src/engine/rng.ts`
- Test: `tests/engine/rng.test.ts`

Mulberry32 with a serializable uint32 state: `SessionState.rngState` stores it, so a session
resumed after a reload continues the same sequence. `int` rejects an empty or fractional range
instead of returning garbage.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/rng.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createRng, pickOne, shuffle } from '../../src/engine/rng';

describe('createRng (mulberry32)', () => {
  it('produces the known mulberry32 sequence for seed 1', () => {
    const rng = createRng(1);
    expect(rng.next()).toBeCloseTo(0.6270739406, 9);
    expect(rng.next()).toBeCloseTo(0.0027357212, 9);
    expect(rng.next()).toBeCloseTo(0.52744704, 8);
    expect(rng.state()).toBe(1199730144);
  });

  it('gives integers in [0, n)', () => {
    const rng = createRng(1);
    expect([rng.int(10), rng.int(10), rng.int(10), rng.int(10), rng.int(10)]).toEqual([
      6, 0, 5, 9, 9,
    ]);
    const many = createRng(99);
    for (let i = 0; i < 1000; i++) {
      const value = many.int(3);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(3);
      const float = many.next();
      expect(float).toBeGreaterThanOrEqual(0);
      expect(float).toBeLessThan(1);
    }
  });

  it('continues the same sequence from a saved state', () => {
    const a = createRng(42);
    a.next();
    a.next();
    const b = createRng(a.state());
    expect([b.next(), b.next()]).toEqual([a.next(), a.next()]);
  });

  it('rejects an empty or fractional range', () => {
    expect(() => createRng(1).int(0)).toThrow(RangeError);
    expect(() => createRng(1).int(2.5)).toThrow(RangeError);
  });
});

describe('shuffle and pickOne', () => {
  it('shuffles a copy deterministically', () => {
    const input = Object.freeze([1, 2, 3, 4, 5]);
    expect(shuffle(input, createRng(7))).toEqual([4, 2, 3, 5, 1]);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffle(input, createRng(8))].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('picks from a list and gives undefined for an empty one', () => {
    expect(pickOne([], createRng(1))).toBeUndefined();
    expect(pickOne(['a', 'b', 'c'], createRng(1))).toBe('b');
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/rng.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/rng.test.ts` with `Error: Cannot find module '../../src/engine/rng' imported from …/tests/engine/rng.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/rng.ts`:

```ts
import type { Rng } from './types';

/**
 * Seeded mulberry32 generator. The seed and the state are uint32; the state is stored in
 * SessionState.rngState, so createRng(rng.state()) continues the same sequence after a reload.
 */
export function createRng(seedOrState: number): Rng {
  let s = seedOrState >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (maxExclusive: number): number => {
    if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
      throw new RangeError(`rng.int needs a positive integer, got ${maxExclusive}`);
    }
    return Math.floor(next() * maxExclusive);
  };
  return { next, int, state: () => s };
}

/** Fisher–Yates shuffle of a copy; the input is never changed. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

export function pickOne<T>(items: readonly T[], rng: Rng): T | undefined {
  if (items.length === 0) return undefined;
  return items[rng.int(items.length)];
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/rng.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  6 passed (6)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/rng.ts tests/engine/rng.test.ts
git commit -m "feat(engine): add the seeded RNG"
```


### Task 9: Local-date helpers

**Files:**
- Create: `src/engine/dates.ts`
- Test: `tests/engine/dates.test.ts`

Local calendar days are plain `"YYYY-MM-DD"` strings injected by the caller ("today").
Arithmetic runs on UTC midnights of the string itself, so it never depends on the device time
zone or on daylight-saving changes. Invalid input throws `RangeError`.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/dates.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isValidLocalDate } from '../../src/engine/dates';

describe('local dates', () => {
  it('adds days across month, leap-day, DST and year boundaries', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
    expect(addDays('2027-10-31', 1)).toBe('2027-11-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('counts whole days in both directions', () => {
    expect(daysBetween('2027-01-04', '2027-01-18')).toBe(14);
    expect(daysBetween('2027-01-18', '2027-01-04')).toBe(-14);
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
  });

  it('accepts only real calendar days in YYYY-MM-DD form', () => {
    expect(isValidLocalDate('2028-02-29')).toBe(true);
    expect(isValidLocalDate('2027-02-29')).toBe(false);
    expect(isValidLocalDate('2027-1-5')).toBe(false);
    expect(isValidLocalDate('2027-01-05T00:00')).toBe(false);
  });

  it('rejects invalid input instead of guessing', () => {
    expect(() => addDays('2027-02-30', 1)).toThrow(RangeError);
    expect(() => addDays('2027-01-01', 0.5)).toThrow(RangeError);
    expect(() => daysBetween('yesterday', '2027-01-01')).toThrow(RangeError);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/dates.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/dates.test.ts` with `Error: Cannot find module '../../src/engine/dates' imported from …/tests/engine/dates.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/dates.ts`:

```ts
import type { LocalDate } from './types';

const DAY_MS = 86_400_000;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Local calendar days are plain "YYYY-MM-DD" strings. Arithmetic runs on UTC midnights of the
 * string itself, so it never depends on the device time zone or on daylight-saving changes.
 */
function utcMidnight(date: string): number | null {
  const match = LOCAL_DATE.exec(date);
  if (!match) return null;
  const [, year, month, day] = match;
  return Date.UTC(Number(year), Number(month) - 1, Number(day));
}

function toIsoDay(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidLocalDate(value: string): boolean {
  const ms = utcMidnight(value);
  return ms !== null && toIsoDay(ms) === value;
}

function requireDate(date: LocalDate): number {
  const ms = utcMidnight(date);
  if (ms === null || toIsoDay(ms) !== date) throw new RangeError(`not a local date: ${date}`);
  return ms;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) throw new RangeError(`days must be an integer, got ${days}`);
  return toIsoDay(requireDate(date) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((requireDate(to) - requireDate(from)) / DAY_MS);
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/dates.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  4 passed (4)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/dates.ts tests/engine/dates.test.ts
git commit -m "feat(engine): add local-date helpers"
```


### Task 10: Engine test fixtures

**Files:**
- Create: `tests/engine/fixtures.ts`
- Test: `tests/engine/fixtures.test.ts`

The engine tests run on a small hand-made content that satisfies Part A's content contract:
vowels A O U I E Y, M (6 syllables), L (5), T (3, a stop), G and C on level 5 (a G12 look-alike
pair), a closed step (LOT = LO+T, TAM = TA+M), reading words, cue words and three E0 phonemes.
The builders create progress records, attempts, session records, minimal tasks and session states.
The fixture test checks the fixture against Part A's `indexContent` and `toGraphemes`.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/fixtures.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CONTENT, INDEX, deepFreeze, item } from './fixtures';

describe('engine test fixtures against the content contract (Part A)', () => {
  it('indexes letters, syllables, words and steps in content order', () => {
    expect(INDEX.letters.get('letter:m')?.glyph).toBe('M');
    expect(INDEX.lettersByGlyph.get('T')?.id).toBe('letter:t');
    expect(INDEX.syllables.get('syl:lot')?.blend).toEqual(['syl:lo', 'letter:t']);
    expect([...INDEX.stepOrder.keys()].slice(5, 9)).toEqual([
      'step:y',
      'step:m',
      'step:l',
      'step:t',
    ]);
    expect(INDEX.steps.get('step:closed-1')?.syllables).toEqual(['syl:lot', 'syl:tam']);
  });

  it('builds E3 cue words from first sound and first glyph (G3)', () => {
    expect(INDEX.e3CueWords.get('letter:y')).toEqual([]);
    expect(INDEX.e3CueWords.get('letter:e')).toEqual(['word:emu']);
    expect(INDEX.e3CueWords.get('letter:l')).toEqual([
      'word:lama',
      'word:lamy',
      'word:lot',
      'word:lis',
      'word:lew',
    ]);
  });

  it('splits displayed texts into graphemes (G1)', () => {
    expect(CONTENT.words.find((w) => w.id === 'word:ucho')?.graphemes).toEqual(['U', 'CH', 'O']);
    expect(CONTENT.words.find((w) => w.id === 'word:motyle')?.parts).toEqual([
      'syl:mo',
      'syl:ty',
      'syl:le',
    ]);
  });

  it('freezes plain data deeply', () => {
    const p = deepFreeze({ list: [item('letter:a')] });
    expect(Object.isFrozen(p.list[0]?.recent)).toBe(true);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/fixtures.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/fixtures.test.ts` with `Error: Cannot find module './fixtures' imported from …/tests/engine/fixtures.test.ts`.

- [ ] **Step 3: Implement**

Create `tests/engine/fixtures.ts`:

```ts
/**
 * Hand-made content and builders for the engine tests. The content is small on purpose:
 * vowels A O U I E Y (level 1), M with 6 syllables and L with 5 (level 2), T with 3 (level 2b),
 * then on level 5: G (GA GO), a closed step (LOT = LO+T, TAM = TA+M) and C (CA CO).
 * It is not the real curriculum (Part A); it only has to satisfy the content contract.
 */
import { toGraphemes } from '../../src/content/graphemes';
import { indexContent, itemKindOf, LEVEL_ORDER } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type {
  AttemptLog,
  AudioAvailability,
  AudioKey,
  Content,
  ContentIndex,
  E0Task,
  E2Task,
  EngineContext,
  EngineParams,
  FirstAttempt,
  ItemId,
  ItemProgress,
  LetterDef,
  LetterId,
  LevelId,
  LocalDate,
  PhonemeDef,
  PlanningView,
  ProgressMap,
  SessionRecord,
  SessionState,
  SessionTaskEntry,
  StepDef,
  StepId,
  SyllableDef,
  SyllableId,
  TaskAnswer,
  WordDef,
  WordId,
  WordPart,
} from '../../src/engine/types';

export const TODAY: LocalDate = '2027-01-11';
export const YESTERDAY: LocalDate = '2027-01-10';
export const TOMORROW: LocalDate = '2027-01-12';
/** An earlier day for "introduced long ago". */
export const EARLIER: LocalDate = '2027-01-04';

const STOPS = new Set(['T', 'G', 'C']);
const VOWELS = ['A', 'O', 'U', 'I', 'E', 'Y'] as const;

const lower = (s: string): string => s.toLowerCase();

function letter(glyph: string, level: LevelId, cueWord: WordId | null): LetterDef {
  const vowel = (VOWELS as readonly string[]).includes(glyph);
  return {
    id: `letter:${lower(glyph)}`,
    glyph,
    phoneme: lower(glyph),
    vowel,
    continuant: !STOPS.has(glyph),
    level,
    step: `step:${lower(glyph)}`,
    cueWord,
  };
}

const LETTERS: readonly LetterDef[] = [
  letter('A', '1', 'word:auto'),
  letter('O', '1', 'word:oko'),
  letter('U', '1', 'word:ucho'),
  letter('I', '1', 'word:igla'),
  letter('E', '1', 'word:emu'),
  letter('Y', '1', null),
  letter('M', '2', 'word:mis'),
  letter('L', '2', 'word:lis'),
  letter('T', '2b', 'word:tort'),
  letter('G', '5', 'word:gitara'),
  letter('C', '5', 'word:cytryna'),
];

function openSyllable(text: string, level: LevelId): SyllableDef {
  return {
    id: `syl:${lower(text)}`,
    text,
    graphemes: toGraphemes(text),
    kind: 'open',
    blend: [`letter:${lower(text.charAt(0))}`, `letter:${lower(text.charAt(1))}`],
    level,
    step: `step:${lower(text.charAt(0))}`,
  };
}

function closedSyllable(text: string, step: StepId): SyllableDef {
  return {
    id: `syl:${lower(text)}`,
    text,
    graphemes: toGraphemes(text),
    kind: 'closed',
    blend: [`syl:${lower(text.slice(0, 2))}`, `letter:${lower(text.charAt(2))}`],
    level: '5',
    step,
  };
}

const FAMILIES: readonly (readonly [string, LevelId, readonly string[]])[] = [
  ['M', '2', ['MA', 'MO', 'MU', 'MI', 'ME', 'MY']],
  ['L', '2', ['LA', 'LO', 'LU', 'LI', 'LE']],
  ['T', '2b', ['TA', 'TO', 'TY']],
  ['G', '5', ['GA', 'GO']],
  ['C', '5', ['CA', 'CO']],
];

const SYLLABLES: readonly SyllableDef[] = [
  ...FAMILIES.flatMap(([, level, texts]) => texts.map((t) => openSyllable(t, level))),
  closedSyllable('LOT', 'step:closed-1'),
  closedSyllable('TAM', 'step:closed-1'),
];

const familyIds = (glyph: string): SyllableId[] =>
  SYLLABLES.filter((s) => s.kind === 'open' && s.text.startsWith(glyph)).map((s) => s.id);

const vowelStep = (glyph: string): StepDef => ({
  id: `step:${lower(glyph)}`,
  level: '1',
  kind: 'vowel',
  letter: `letter:${lower(glyph)}`,
  syllables: [],
});

const consonantStep = (glyph: string, level: LevelId): StepDef => ({
  id: `step:${lower(glyph)}`,
  level,
  kind: 'consonant',
  letter: `letter:${lower(glyph)}`,
  syllables: familyIds(glyph),
});

const STEPS: readonly StepDef[] = [
  ...VOWELS.map(vowelStep),
  consonantStep('M', '2'),
  consonantStep('L', '2'),
  consonantStep('T', '2b'),
  consonantStep('G', '5'),
  {
    id: 'step:closed-1',
    level: '5',
    kind: 'closed',
    letter: null,
    syllables: ['syl:lot', 'syl:tam'],
  },
  consonantStep('C', '5'),
];

function partOf(text: string): WordPart {
  if ((VOWELS as readonly string[]).includes(text)) return `letter:${lower(text)}`;
  return `syl:${lower(text)}`;
}

function reading(
  slug: string,
  parts: readonly string[],
  level: LevelId,
  number: 'sg' | 'pl',
  e7Eligible: boolean,
  stem: string,
): WordDef {
  const text = parts.join('');
  return {
    id: `word:${slug}`,
    text,
    role: 'reading',
    parts: parts.map(partOf),
    graphemes: toGraphemes(text),
    number,
    image: `IMG_${text}`,
    firstSound: lower(text.charAt(0)),
    level,
    e7Eligible,
    stem,
  };
}

function cue(slug: string, text: string, firstSound: string, level: LevelId): WordDef {
  return {
    id: `word:${slug}`,
    text,
    role: 'cue',
    parts: [],
    graphemes: toGraphemes(text),
    number: 'sg',
    image: `IMG_${slug.toUpperCase()}`,
    firstSound,
    level,
    e7Eligible: false,
    stem: slug,
  };
}

const WORDS: readonly WordDef[] = [
  reading('mama', ['MA', 'MA'], '2', 'sg', false, 'mama'),
  reading('lama', ['LA', 'MA'], '2', 'sg', true, 'lama'),
  reading('lamy', ['LA', 'MY'], '2', 'pl', true, 'lama'),
  reading('emu', ['E', 'MU'], '2', 'sg', true, 'emu'),
  reading('tata', ['TA', 'TA'], '2b', 'sg', false, 'tata'),
  reading('mata', ['MA', 'TA'], '2b', 'sg', true, 'mata'),
  reading('motyle', ['MO', 'TY', 'LE'], '2b', 'pl', true, 'motyl'),
  reading('mamuty', ['MA', 'MU', 'TY'], '2b', 'pl', true, 'mamut'),
  reading('lot', ['LOT'], '5', 'sg', true, 'lot'),
  cue('auto', 'AUTO', 'a', '1'),
  cue('oko', 'OKO', 'o', '1'),
  cue('ucho', 'UCHO', 'u', '1'),
  cue('igla', 'IGŁA', 'i', '1'),
  cue('mis', 'MIŚ', 'm', '0'),
  cue('mysz', 'MYSZ', 'm', '0'),
  cue('lis', 'LIS', 'l', '0'),
  cue('lew', 'LEW', 'l', '0'),
  cue('kot', 'KOT', 'k', '0'),
  cue('kura', 'KURA', 'k', '0'),
  cue('tort', 'TORT', 't', '2b'),
  cue('gitara', 'GITARA', 'g', '5'),
  cue('cytryna', 'CYTRYNA', 'c', '5'),
];

const PHONEMES: readonly PhonemeDef[] = [
  { id: 'phon:k', phoneme: 'k', cueWords: ['word:kot', 'word:kura'] },
  { id: 'phon:l', phoneme: 'l', cueWords: ['word:lis', 'word:lew'] },
  { id: 'phon:m', phoneme: 'm', cueWords: ['word:mis', 'word:mysz'] },
];

export const CONTENT: Content = {
  levelOrder: LEVEL_ORDER,
  letters: LETTERS,
  syllables: SYLLABLES,
  words: WORDS,
  phonemes: PHONEMES,
  steps: STEPS,
  visualPairs: [['letter:c', 'letter:g']],
  pictureConflicts: [],
};

export const INDEX: ContentIndex = indexContent(CONTENT);

export const PARAMS: EngineParams = DEFAULT_ENGINE_PARAMS;

/* ---------------------------------------------------------------- audio fakes */

export const allAudio: AudioAvailability = { has: () => true, isRecorded: () => true };
export const noAudio: AudioAvailability = { has: () => false, isRecorded: () => false };
/** Generated files exist for everything, but the parent recorded only the phonemes. */
export const recordedOnlyPhonemes: AudioAvailability = {
  has: () => true,
  isRecorded: (key: AudioKey) => key.startsWith('ph:'),
};
/** Everything available except the given keys (neither generated nor recorded). */
export function audioWithout(...missing: AudioKey[]): AudioAvailability {
  const gone = new Set<AudioKey>(missing);
  return { has: (key) => !gone.has(key), isRecorded: (key) => !gone.has(key) };
}

export function ctxOf(
  audio: AudioAvailability = allAudio,
  params: EngineParams = PARAMS,
): EngineContext {
  return { index: INDEX, params, audio };
}

/** A planning view over `progress` with all audio, nothing new today and no confusions. */
export function viewOf(progress: ProgressMap, overrides: Partial<PlanningView> = {}): PlanningView {
  return {
    index: INDEX,
    params: PARAMS,
    audio: allAudio,
    today: TODAY,
    progress,
    newToday: new Set<ItemId>(),
    confusions: new Map<ItemId, ReadonlyMap<ItemId, number>>(),
    e0Done: false,
    ...overrides,
  };
}

/* ---------------------------------------------------------------- progress builders */

/** "1101" -> first attempts on `date`, oldest first ("1" = correct). */
export function recentOf(pattern: string, date: LocalDate = YESTERDAY): FirstAttempt[] {
  return [...pattern].map((c) => ({ date, correct: c === '1' }));
}

/** An introduced item, by default learned long ago, box 0, due today, never answered. */
export function item(id: ItemId, overrides: Partial<ItemProgress> = {}): ItemProgress {
  return {
    id,
    kind: itemKindOf(id),
    box: 0,
    dueDate: TODAY,
    introducedAt: EARLIER,
    introducedBy: 'engine',
    correctDays: [],
    recent: [],
    gradedCount: 0,
    day: null,
    masteredAt: null,
    ...overrides,
  };
}

/** A mastered item: box 3, two correct days, not due today. */
export function masteredItem(id: ItemId, overrides: Partial<ItemProgress> = {}): ItemProgress {
  return item(id, {
    box: 3,
    dueDate: TOMORROW,
    correctDays: [EARLIER, YESTERDAY],
    recent: recentOf('11111'),
    gradedCount: 5,
    masteredAt: YESTERDAY,
    ...overrides,
  });
}

/** An item that passes the D5 gate: 5 first attempts, 4 correct, correct on 2 days. */
export function passingItem(id: ItemId, overrides: Partial<ItemProgress> = {}): ItemProgress {
  return item(id, {
    box: 2,
    dueDate: TOMORROW,
    correctDays: [EARLIER, YESTERDAY],
    recent: recentOf('11011'),
    gradedCount: 5,
    ...overrides,
  });
}

export function progressOf(...items: readonly ItemProgress[]): ProgressMap {
  const out: Partial<Record<ItemId, ItemProgress>> = {};
  for (const p of items) out[p.id] = p;
  return out;
}

export const VOWEL_IDS: readonly LetterId[] = VOWELS.map((v): LetterId => `letter:${lower(v)}`);
export const M_FAMILY: readonly SyllableId[] = familyIds('M');
export const L_FAMILY: readonly SyllableId[] = familyIds('L');

/* ---------------------------------------------------------------- log builders */

export function attempt(overrides: Partial<AttemptLog> = {}): AttemptLog {
  return {
    at: 0,
    date: TODAY,
    sessionId: 's1',
    taskIndex: 0,
    exercise: 'E2_FIND_LETTER',
    target: 'letter:a',
    expected: null,
    chosen: 'letter:a',
    options: ['letter:a', 'letter:o'],
    correct: true,
    attemptNo: 1,
    hintUsed: false,
    responseMs: 1500,
    scheduled: true,
    ...overrides,
  };
}

export function sessionRecord(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: 'rec',
    date: TODAY,
    kind: 'regular',
    length: 'normal',
    startedAt: 0,
    endedAt: 1,
    endReason: 'complete',
    tasks: 0,
    graded: 0,
    correct: 0,
    newStep: null,
    continuedStep: null,
    introduced: [],
    e0: { total: 0, correct: 0 },
    checkpoint: null,
    mastered: [],
    ...overrides,
  };
}

/* ---------------------------------------------------------------- task and state builders */

/** A minimal E2 task (for tests that only need a task shape). */
export function e2Task(overrides: Partial<E2Task> = {}): E2Task {
  return {
    id: 's1#0',
    index: 0,
    exercise: 'E2_FIND_LETTER',
    target: 'letter:a',
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'review',
    prompt: ['phr:gdzie_jest', 'ph:a'],
    requiredAudio: [],
    display: ['A', 'O'],
    options: [
      { item: 'letter:a', text: 'A', image: null, audio: null },
      { item: 'letter:o', text: 'O', image: null, audio: null },
    ],
    correctIndex: 0,
    ...overrides,
  };
}

/** A minimal E0 task. */
export function e0Task(overrides: Partial<E0Task> = {}): E0Task {
  return {
    id: 's1#0',
    index: 0,
    exercise: 'E0_FIRST_SOUND_PIC',
    target: 'phon:k',
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'e0',
    prompt: ['phr:posluchaj', 'word:kot', 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'],
    requiredAudio: [],
    display: [],
    options: [
      { item: 'phon:k', text: null, image: null, audio: 'ph:k' },
      { item: 'phon:l', text: null, image: null, audio: 'ph:l' },
    ],
    correctIndex: 0,
    cueWord: 'word:kot',
    image: 'IMG_KOT',
    ...overrides,
  };
}

/** A task entry with an answer (or none when `answer` is null). */
export function entry(task: E2Task | E0Task, answer: TaskAnswer | null): SessionTaskEntry {
  return {
    task,
    result: answer === null ? null : { taskId: task.id, answer, attempts: [], at: 0 },
  };
}

/** A session state literal with nothing planned yet. */
export function sessionState(overrides: Partial<SessionState> = {}): SessionState {
  return {
    version: 1,
    id: 's1',
    kind: 'regular',
    date: TODAY,
    length: 'normal',
    startedAt: 0,
    rngState: 1,
    progress: {},
    attempts: [],
    sessions: [],
    scheduledAtStart: [],
    tasks: [],
    errors: {},
    removed: [],
    requeue: [],
    masteredInSession: [],
    forceEasy: false,
    warmupTarget: 3,
    checkpoint: null,
    block: null,
    lateStartPending: false,
    end: null,
    ...overrides,
  };
}

/* ---------------------------------------------------------------- immutability */

/** Recursively freezes plain objects and arrays (Maps and Sets are left alone). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) {
      Object.freeze(value);
      for (const child of Object.values(value)) deepFreeze(child);
    }
  }
  return value;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/fixtures.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  4 passed (4)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add tests/engine/fixtures.ts tests/engine/fixtures.test.ts
git commit -m "test(engine): add hand-made content fixtures for engine tests"
```


### Task 11: Item id helpers

**Files:**
- Create: `src/engine/ids.ts`
- Test: `tests/engine/ids.test.ts`

Type guards over item ids (the kind is the id prefix, Part A's `itemKindOf`) and content
lookups: does an item exist, its displayed text, its level.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/ids.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  isLetterId,
  isPhonemeId,
  isSyllableId,
  isWordId,
  itemExists,
  itemLevel,
  itemText,
} from '../../src/engine/ids';
import type { ItemId } from '../../src/engine/types';
import { INDEX } from './fixtures';

const ids: readonly ItemId[] = ['letter:m', 'syl:ma', 'word:mama', 'phon:m'];

describe('item id guards', () => {
  it('recognise exactly one kind per id', () => {
    expect(ids.map(isLetterId)).toEqual([true, false, false, false]);
    expect(ids.map(isSyllableId)).toEqual([false, true, false, false]);
    expect(ids.map(isWordId)).toEqual([false, false, true, false]);
    expect(ids.map(isPhonemeId)).toEqual([false, false, false, true]);
  });
});

describe('content lookups', () => {
  it('knows which items exist', () => {
    expect(ids.map((id) => itemExists(INDEX, id))).toEqual([true, true, true, true]);
    const gone: readonly ItemId[] = ['letter:q', 'syl:qa', 'word:qq', 'phon:q'];
    expect(gone.map((id) => itemExists(INDEX, id))).toEqual([false, false, false, false]);
  });

  it('gives the displayed text of letters, syllables and words only', () => {
    expect(ids.map((id) => itemText(INDEX, id))).toEqual(['M', 'MA', 'MAMA', null]);
    expect(itemText(INDEX, 'letter:q')).toBeNull();
  });

  it('gives the level of letters and syllables only', () => {
    expect(ids.map((id) => itemLevel(INDEX, id))).toEqual(['2', '2', null, null]);
    expect(itemLevel(INDEX, 'syl:lot')).toBe('5');
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/ids.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/ids.test.ts` with `Error: Cannot find module '../../src/engine/ids' imported from …/tests/engine/ids.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/ids.ts`:

```ts
import { itemKindOf } from '../content/index';
import type {
  ContentIndex,
  ItemId,
  LetterId,
  LevelId,
  PhonemeId,
  SyllableId,
  WordId,
} from './types';

/** Type guards over item ids (the kind is the id prefix, see itemKindOf). */
export function isLetterId(id: ItemId): id is LetterId {
  return itemKindOf(id) === 'letter';
}

export function isSyllableId(id: ItemId): id is SyllableId {
  return itemKindOf(id) === 'syllable';
}

export function isWordId(id: ItemId): id is WordId {
  return itemKindOf(id) === 'word';
}

export function isPhonemeId(id: ItemId): id is PhonemeId {
  return itemKindOf(id) === 'phoneme';
}

/** The item is defined in the content (false after a content change removed it). */
export function itemExists(index: ContentIndex, id: ItemId): boolean {
  if (isLetterId(id)) return index.letters.has(id);
  if (isSyllableId(id)) return index.syllables.has(id);
  if (isWordId(id)) return index.words.has(id);
  return index.phonemes.has(id);
}

/** Text shown on a tile: glyph, syllable or word text; null for phonemes and unknown items. */
export function itemText(index: ContentIndex, id: ItemId): string | null {
  if (isLetterId(id)) return index.letters.get(id)?.glyph ?? null;
  if (isSyllableId(id)) return index.syllables.get(id)?.text ?? null;
  if (isWordId(id)) return index.words.get(id)?.text ?? null;
  return null;
}

/** Program level of a letter or syllable; null for words, phonemes and unknown items. */
export function itemLevel(index: ContentIndex, id: ItemId): LevelId | null {
  if (isLetterId(id)) return index.letters.get(id)?.level ?? null;
  if (isSyllableId(id)) return index.syllables.get(id)?.level ?? null;
  return null;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/ids.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  4 passed (4)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/ids.ts tests/engine/ids.test.ts
git commit -m "feat(engine): add item id helpers"
```


### Task 12: Leitner day ledger and derived item state (G5)

**Files:**
- Create: `src/engine/leitner.ts`
- Test: `tests/engine/leitner.test.ts`

The G5 Leitner fix exactly as in UWAGI: a day ledger per item. The first graded answer of the
day decides: `correct` on a scheduled item (due at the session start, or new) raises the box by 1,
at most once a day; `wrong` sets the box to max(0, start-of-day box - 2) at any time of the day,
cancels that day's rise and makes the item due tomorrow; `hinted` and `secondTry` keep the box
(a due item comes back tomorrow). The state new / learning / mastered is derived, never stored:
mastered = box >= 3 and correct on >= 2 days; `masteredAt` is set once (G16 sticker). Parent-known
letters (Z4) start in box 3.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/leitner.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/dates';
import {
  applyAnswer,
  applyKnownLetters,
  intervalDays,
  isDue,
  itemState,
  newProgress,
  progressRecords,
} from '../../src/engine/leitner';
import type { Box, ItemProgress, TaskGrade } from '../../src/engine/types';
import { PARAMS, TODAY, TOMORROW, YESTERDAY, deepFreeze, item, progressOf } from './fixtures';

const D = TODAY;

function answer(
  p: ItemProgress,
  grades: readonly TaskGrade[],
  day: string = D,
  scheduled = true,
): ItemProgress {
  return grades.reduce(
    (acc, grade) => applyAnswer(deepFreeze(acc), grade, { today: day, scheduled }, PARAMS),
    p,
  );
}

describe('newProgress', () => {
  it('starts an engine item in box 0, due today, with an empty history', () => {
    expect(newProgress('letter:m', 'letter', D, 'engine', PARAMS)).toEqual({
      id: 'letter:m',
      kind: 'letter',
      box: 0,
      dueDate: D,
      introducedAt: D,
      introducedBy: 'engine',
      correctDays: [],
      recent: [],
      gradedCount: 0,
      day: null,
      masteredAt: null,
    });
  });

  it('starts a parent-known letter in box known.initialBox (Z4)', () => {
    const p = newProgress('letter:m', 'letter', D, 'parent', PARAMS);
    expect(p.box).toBe(3);
    expect(p.introducedBy).toBe('parent');
    expect(itemState(p, PARAMS)).toBe('learning');
  });
});

describe('applyAnswer (G5 day ledger)', () => {
  it('1: five correct answers on the intro day give box 1, due tomorrow', () => {
    const p = answer(newProgress('letter:m', 'letter', D, 'engine', PARAMS), [
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ]);
    expect(p.box).toBe(1);
    expect(p.dueDate).toBe(TOMORROW);
    expect(p.correctDays).toEqual([D]);
    expect(p.gradedCount).toBe(5);
  });

  it('2: correct, wrong, wrong on a box-1 day drops once from the start of the day', () => {
    const p = answer(item('letter:m', { box: 1 }), ['correct', 'wrong', 'wrong']);
    expect(p.box).toBe(0);
    expect(p.dueDate).toBe(TOMORROW);
    expect(p.day).toEqual({ date: D, startBox: 1, graded: 3, rose: false, dropped: true });
  });

  it('3: a second try on a due box-4 item keeps the box and makes it due tomorrow', () => {
    const p = answer(item('letter:m', { box: 4 }), ['secondTry', 'correct']);
    expect(p.box).toBe(4);
    expect(p.dueDate).toBe(TOMORROW);
    const nextDay = answer(p, ['correct'], TOMORROW);
    expect(nextDay.box).toBe(5);
    expect(nextDay.dueDate).toBe(addDays(TOMORROW, 14));
  });

  it('4: an unscheduled correct answer cannot raise the box but counts as a correct day', () => {
    const p = answer(item('letter:m', { box: 2, dueDate: addDays(D, 2) }), ['correct'], D, false);
    expect(p.box).toBe(2);
    expect(p.dueDate).toBe(addDays(D, 2));
    expect(p.correctDays).toEqual([D]);
    expect(p.recent).toEqual([{ date: D, correct: true }]);
  });

  it('4a: an unscheduled wrong answer lowers the box and makes it due tomorrow', () => {
    const p = answer(item('letter:m', { box: 2, dueDate: addDays(D, 2) }), ['wrong'], D, false);
    expect(p.box).toBe(0);
    expect(p.dueDate).toBe(TOMORROW);
  });

  it('5: reaching box 3 with two correct days masters the item once (G16 sticker)', () => {
    const p = answer(item('letter:m', { box: 2, correctDays: ['2027-01-07', YESTERDAY] }), [
      'correct',
    ]);
    expect(p.box).toBe(3);
    expect(itemState(p, PARAMS)).toBe('mastered');
    expect(p.masteredAt).toBe(D);
    const later = answer(p, ['wrong'], TOMORROW);
    expect(later.box).toBe(1);
    expect(itemState(later, PARAMS)).toBe('learning');
    expect(later.masteredAt).toBe(D);
  });

  it('6: a parent-known letter rises to 4 but stays learning until a 2nd correct day', () => {
    const known = newProgress('letter:m', 'letter', D, 'parent', PARAMS);
    const up = answer(known, ['correct']);
    expect(up.box).toBe(4);
    expect(up.dueDate).toBe(addDays(D, 7));
    expect(itemState(up, PARAMS)).toBe('learning');
    expect(answer(known, ['wrong']).box).toBe(1);
  });

  it('hinted and secondTry first answers leave the box unchanged', () => {
    expect(answer(item('letter:m', { box: 2 }), ['hinted']).box).toBe(2);
    expect(answer(item('letter:m', { box: 2 }), ['secondTry']).box).toBe(2);
  });

  it('a later correct answer cannot rise after a first non-correct one', () => {
    expect(answer(item('letter:m', { box: 2 }), ['hinted', 'correct']).box).toBe(2);
    expect(answer(item('letter:m', { box: 2 }), ['wrong', 'correct']).box).toBe(0);
  });

  it('a wrong answer after a rise cancels the rise; two wrong answers drop only once', () => {
    expect(answer(item('letter:m', { box: 3 }), ['correct', 'wrong']).box).toBe(1);
    expect(answer(item('letter:m', { box: 4 }), ['wrong', 'wrong']).box).toBe(2);
  });

  it('a new day starts a new ledger', () => {
    const day1 = answer(item('letter:m', { box: 1 }), ['correct']);
    const day2 = answer({ ...day1, dueDate: TOMORROW }, ['correct'], TOMORROW);
    expect(day2.box).toBe(3);
    expect(day2.day?.startBox).toBe(2);
  });

  it('box 5 stays 5', () => {
    expect(answer(item('letter:m', { box: 5 }), ['correct']).box).toBe(5);
  });

  it('a never-graded intro stays due; box 0 is never due again the same day', () => {
    const intro = newProgress('syl:ma', 'syllable', D, 'engine', PARAMS);
    expect(isDue(intro, D)).toBe(true);
    const after = answer(intro, ['secondTry']);
    expect(after.box).toBe(0);
    expect(isDue(after, D)).toBe(false);
  });

  it('keeps only the last unlock.window first attempts; hinted is not correct', () => {
    const p = answer(item('letter:m', { box: 1 }), [
      'correct',
      'hinted',
      'correct',
      'secondTry',
      'correct',
      'correct',
    ]);
    expect(p.recent.map((r) => r.correct)).toEqual([false, true, false, true, true]);
  });

  it('keeps correct days unique and sorted', () => {
    const p = answer(item('letter:m', { correctDays: [YESTERDAY, TOMORROW] }), [
      'correct',
      'correct',
    ]);
    expect(p.correctDays).toEqual([YESTERDAY, D, TOMORROW]);
  });
});

describe('itemState, isDue, intervalDays', () => {
  it('derives the state from box and correct days', () => {
    expect(itemState(undefined, PARAMS)).toBe('new');
    expect(itemState(item('letter:m', { box: 3, correctDays: [D] }), PARAMS)).toBe('learning');
    expect(itemState(item('letter:m', { box: 3, correctDays: [YESTERDAY, D] }), PARAMS)).toBe(
      'mastered',
    );
    expect(
      itemState(item('letter:m', { box: 2, correctDays: ['a', 'b', 'c', 'd', 'e'] }), PARAMS),
    ).toBe('learning');
  });

  it('is due on and after the due date', () => {
    expect(isDue(item('letter:m', { dueDate: D }), D)).toBe(true);
    expect(isDue(item('letter:m', { dueDate: YESTERDAY }), D)).toBe(true);
    expect(isDue(item('letter:m', { dueDate: TOMORROW }), D)).toBe(false);
  });

  it('reads the interval of each box from the params', () => {
    const boxes: readonly Box[] = [0, 1, 2, 3, 4, 5];
    expect(boxes.map((b) => intervalDays(b, PARAMS))).toEqual([0, 1, 2, 4, 7, 14]);
  });
});

describe('applyKnownLetters (Z4)', () => {
  it('creates parent records once and never touches existing ones', () => {
    const existing = item('letter:a', { box: 1 });
    const before = deepFreeze(progressOf(existing));
    const after = applyKnownLetters(before, ['letter:a', 'letter:m'], D, PARAMS);
    expect(after['letter:a']).toBe(existing);
    expect(after['letter:m']).toMatchObject({ box: 3, introducedBy: 'parent', dueDate: D });
    expect(applyKnownLetters(after, ['letter:a', 'letter:m'], TOMORROW, PARAMS)).toEqual(after);
  });
});

describe('progressRecords', () => {
  it('lists the records of a progress map', () => {
    const a = item('letter:a');
    const m = item('letter:m');
    expect(progressRecords(progressOf(a, m))).toEqual([a, m]);
    expect(progressRecords({})).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/leitner.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/leitner.test.ts` with `Error: Cannot find module '../../src/engine/leitner' imported from …/tests/engine/leitner.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/leitner.ts`:

```ts
import { addDays } from './dates';
import type {
  Box,
  DayLedger,
  EngineParams,
  ItemId,
  ItemKind,
  ItemProgress,
  ItemState,
  LetterId,
  LocalDate,
  ProgressMap,
  TaskGrade,
} from './types';

const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];

function toBox(n: number): Box {
  return BOXES[Math.max(0, Math.min(5, Math.trunc(n)))] ?? 0;
}

export function intervalDays(box: Box, params: EngineParams): number {
  return params.leitner.intervalDays[box];
}

/** A new record: box 0 due today, or box known.initialBox for a parent-known letter (Z4). */
export function newProgress(
  id: ItemId,
  kind: ItemKind,
  today: LocalDate,
  by: 'engine' | 'parent',
  params: EngineParams,
): ItemProgress {
  return {
    id,
    kind,
    box: by === 'parent' ? params.known.initialBox : 0,
    dueDate: today,
    introducedAt: today,
    introducedBy: by,
    correctDays: [],
    recent: [],
    gradedCount: 0,
    day: null,
    masteredAt: null,
  };
}

/** Derived, never stored (G5): new / learning / mastered. */
export function itemState(progress: ItemProgress | undefined, params: EngineParams): ItemState {
  if (progress === undefined) return 'new';
  const mastered =
    progress.box >= params.mastery.minBox &&
    progress.correctDays.length >= params.mastery.minCorrectDays;
  return mastered ? 'mastered' : 'learning';
}

export function isDue(progress: ItemProgress, today: LocalDate): boolean {
  return progress.dueDate <= today;
}

/**
 * G5 day ledger. The first graded answer of the day decides: "correct" on a scheduled item
 * raises the box by `up` (at most once a day); "wrong" sets it to max(0, start-of-day box -
 * down) at any time of the day and cancels that day's rise; "hinted" and "secondTry" leave the
 * box alone. Later answers and answers to unscheduled items can therefore only lower the box.
 */
export function applyAnswer(
  progress: ItemProgress,
  grade: TaskGrade,
  ctx: { today: LocalDate; scheduled: boolean },
  params: EngineParams,
): ItemProgress {
  const { today, scheduled } = ctx;
  const ledger: DayLedger =
    progress.day !== null && progress.day.date === today
      ? progress.day
      : { date: today, startBox: progress.box, graded: 0, rose: false, dropped: false };
  const first = ledger.graded === 0;
  let box = progress.box;
  let dueDate = progress.dueDate;
  let rose = ledger.rose;
  let dropped = ledger.dropped;
  if (grade === 'wrong') {
    box = toBox(ledger.startBox - params.leitner.down);
    dueDate = addDays(today, params.leitner.afterWrongDueDays);
    rose = false;
    dropped = true;
  } else if (grade === 'correct' && first && scheduled) {
    box = toBox(ledger.startBox + params.leitner.up);
    dueDate = addDays(today, intervalDays(box, params));
    rose = true;
  } else if (dueDate <= today) {
    dueDate = addDays(today, params.leitner.retryDueDays);
  }
  const correct = grade === 'correct';
  const correctDays = correct
    ? [...new Set([...progress.correctDays, today])].sort()
    : progress.correctDays;
  const next: ItemProgress = {
    ...progress,
    box,
    dueDate,
    correctDays,
    recent: [...progress.recent, { date: today, correct }].slice(-params.unlock.window),
    gradedCount: progress.gradedCount + 1,
    day: { date: today, startBox: ledger.startBox, graded: ledger.graded + 1, rose, dropped },
  };
  if (next.masteredAt === null && itemState(next, params) === 'mastered') {
    return { ...next, masteredAt: today };
  }
  return next;
}

/** The records of a progress map (every introduced item), in insertion order. */
export function progressRecords(progress: ProgressMap): ItemProgress[] {
  return Object.values(progress).filter((p): p is ItemProgress => p !== undefined);
}

/** Z4: records for parent-known letters, created once; existing records are never touched. */
export function applyKnownLetters(
  progress: ProgressMap,
  known: readonly LetterId[],
  today: LocalDate,
  params: EngineParams,
): ProgressMap {
  const out: Partial<Record<ItemId, ItemProgress>> = { ...progress };
  for (const id of known) {
    if (out[id] === undefined) out[id] = newProgress(id, 'letter', today, 'parent', params);
  }
  return out;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/leitner.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  22 passed (22)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/leitner.ts tests/engine/leitner.test.ts
git commit -m "feat(engine): add the Leitner day ledger and derived item state"
```


### Task 13: Answer statistics: grades, gate numbers, confusions, weak-day accuracy, E0 status

**Files:**
- Create: `src/engine/stats.ts`
- Test: `tests/engine/stats.test.ts`

Task grade from attempts, the D5 gate numbers of one item (last `unlock.window` first
attempts), confusion pairs of the last 14 days (§5.3, G15), the session accuracy the weak-day rule
reads (G6) and the E0 side-path status (G8).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/stats.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/dates';
import {
  confusions,
  e0Status,
  firstAttemptStats,
  gradeFromAttempts,
  sessionAccuracy,
} from '../../src/engine/stats';
import {
  PARAMS,
  TODAY,
  attempt,
  deepFreeze,
  e0Task,
  e2Task,
  entry,
  item,
  recentOf,
  sessionRecord,
  sessionState,
} from './fixtures';

describe('gradeFromAttempts', () => {
  it('maps attempts to the task grade', () => {
    expect(gradeFromAttempts([attempt()])).toBe('correct');
    expect(gradeFromAttempts([attempt({ hintUsed: true })])).toBe('hinted');
    expect(
      gradeFromAttempts([attempt({ correct: false }), attempt({ attemptNo: 2, correct: true })]),
    ).toBe('secondTry');
    expect(
      gradeFromAttempts([attempt({ correct: false }), attempt({ attemptNo: 2, correct: false })]),
    ).toBe('wrong');
    expect(gradeFromAttempts([attempt({ correct: false })])).toBe('wrong');
  });

  it('throws without a first attempt', () => {
    expect(() => gradeFromAttempts([])).toThrow(/no first attempt/);
  });
});

describe('firstAttemptStats', () => {
  it('reads the last unlock.window first attempts', () => {
    expect(firstAttemptStats(item('letter:a', { recent: recentOf('11101') }), PARAMS)).toEqual({
      count: 5,
      correct: 4,
      accuracy: 0.8,
    });
    const narrow = { ...PARAMS, unlock: { ...PARAMS.unlock, window: 3 } };
    expect(firstAttemptStats(item('letter:a', { recent: recentOf('00111') }), narrow)).toEqual({
      count: 3,
      correct: 3,
      accuracy: 1,
    });
    expect(firstAttemptStats(item('letter:a'), PARAMS).accuracy).toBe(0);
  });
});

describe('confusions (G15)', () => {
  const wrong = (daysAgo: number, overrides = {}) =>
    attempt({
      date: addDays(TODAY, -daysAgo),
      target: 'letter:m',
      chosen: 'letter:l',
      correct: false,
      ...overrides,
    });

  it('counts wrong attempts of the last 14 days in both directions', () => {
    const map = confusions(deepFreeze([wrong(13), wrong(0), wrong(14)]), TODAY, PARAMS);
    expect(map.get('letter:m')?.get('letter:l')).toBe(2);
    expect(map.get('letter:l')?.get('letter:m')).toBe(2);
  });

  it('ignores correct attempts, pairs of different kinds, self pairs and future days', () => {
    const map = confusions(
      [
        wrong(1, { correct: true }),
        wrong(1, { chosen: 'syl:ma' }),
        wrong(1, { chosen: 'letter:m' }),
        wrong(-1),
      ],
      TODAY,
      PARAMS,
    );
    expect(map.size).toBe(0);
  });

  it('pairs the expected slot part with the chosen tile in E6', () => {
    const map = confusions(
      [
        wrong(1, {
          exercise: 'E6_BUILD_WORD',
          target: 'word:lama',
          expected: 'syl:la',
          chosen: 'syl:ma',
        }),
      ],
      TODAY,
      PARAMS,
    );
    expect(map.get('syl:la')?.get('syl:ma')).toBe(1);
    expect(map.has('word:lama')).toBe(false);
  });
});

describe('sessionAccuracy (weak day, G6)', () => {
  it('counts graded answered non-E0 tasks; only "correct" is correct', () => {
    const state = sessionState({
      tasks: [
        entry(e2Task({ id: 'a' }), 'correct'),
        entry(e2Task({ id: 'b' }), 'hinted'),
        entry(e2Task({ id: 'c' }), 'secondTry'),
        entry(e0Task({ id: 'd' }), 'correct'),
        entry(e2Task({ id: 'e', graded: false }), 'ungraded'),
        entry(e2Task({ id: 'f' }), null),
      ],
    });
    expect(sessionAccuracy(state)).toEqual({ answers: 3, correct: 1 });
  });
});

describe('e0Status (G8 side path)', () => {
  const withE0 = (date: string, total: number, correct: number) =>
    sessionRecord({ id: date, date, e0: { total, correct } });

  it('is not done after two sessions with E0', () => {
    expect(e0Status([withE0('2027-01-01', 2, 2), withE0('2027-01-02', 2, 2)], PARAMS).done).toBe(
      false,
    );
  });

  it('is done when the last three sessions with E0 reach 80% over at least 3 answers', () => {
    const sessions = [
      withE0('2027-01-03', 1, 1),
      withE0('2027-01-01', 1, 1),
      withE0('2027-01-02', 1, 1),
    ];
    expect(e0Status(sessions, PARAMS)).toEqual({ done: true, sessionsWithE0: 3, accuracy: 1 });
  });

  it('is not done at 2 of 3 correct', () => {
    const sessions = [
      withE0('2027-01-01', 1, 1),
      withE0('2027-01-02', 1, 0),
      withE0('2027-01-03', 1, 1),
    ];
    expect(e0Status(sessions, PARAMS).done).toBe(false);
  });

  it('ignores sessions without E0 and looks only at the last three with E0, by date', () => {
    const sessions = [
      withE0('2027-01-05', 2, 2),
      withE0('2027-01-01', 2, 0),
      withE0('2027-01-03', 0, 0),
      withE0('2027-01-04', 2, 2),
      withE0('2027-01-02', 2, 2),
    ];
    expect(e0Status(sessions, PARAMS)).toEqual({ done: true, sessionsWithE0: 4, accuracy: 1 });
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/stats.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/stats.test.ts` with `Error: Cannot find module '../../src/engine/stats' imported from …/tests/engine/stats.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/stats.ts`:

```ts
import { itemKindOf } from '../content/index';
import { daysBetween } from './dates';
import type {
  AttemptLog,
  EngineParams,
  ItemId,
  ItemProgress,
  LocalDate,
  SessionRecord,
  SessionState,
  TaskGrade,
} from './types';

/**
 * Task grade from its attempts: attempt 1 right without a hint -> correct; right after a hint
 * (E7 hint button, idle highlight) -> hinted; attempt 1 wrong and attempt 2 right -> secondTry;
 * otherwise wrong. Throws when there is no first attempt.
 */
export function gradeFromAttempts(attempts: readonly AttemptLog[]): TaskGrade {
  const first = attempts.find((a) => a.attemptNo === 1);
  if (first === undefined) throw new Error('gradeFromAttempts: no first attempt');
  if (first.correct) return first.hintUsed ? 'hinted' : 'correct';
  const second = attempts.find((a) => a.attemptNo === 2);
  return second?.correct === true ? 'secondTry' : 'wrong';
}

/** D5 gate numbers of one item: its last unlock.window first attempts. */
export function firstAttemptStats(
  progress: ItemProgress,
  params: EngineParams,
): { count: number; correct: number; accuracy: number } {
  const window = progress.recent.slice(-params.unlock.window);
  const correct = window.filter((a) => a.correct).length;
  return {
    count: window.length,
    correct,
    accuracy: window.length === 0 ? 0 : correct / window.length,
  };
}

/**
 * Confusion pairs (G15): wrong attempts of the last confusionWindowDays days, counted in both
 * directions, same item kind only. E6 attempts pair the expected slot part with the chosen tile.
 */
export function confusions(
  attempts: readonly AttemptLog[],
  today: LocalDate,
  params: EngineParams,
): ReadonlyMap<ItemId, ReadonlyMap<ItemId, number>> {
  const out = new Map<ItemId, Map<ItemId, number>>();
  const add = (from: ItemId, to: ItemId): void => {
    const row = out.get(from) ?? new Map<ItemId, number>();
    row.set(to, (row.get(to) ?? 0) + 1);
    out.set(from, row);
  };
  for (const a of attempts) {
    if (a.correct) continue;
    const age = daysBetween(a.date, today);
    if (age < 0 || age >= params.session.confusionWindowDays) continue;
    const target = a.expected ?? a.target;
    if (target === a.chosen || itemKindOf(target) !== itemKindOf(a.chosen)) continue;
    add(target, a.chosen);
    add(a.chosen, target);
  }
  return out;
}

/** Graded, answered, non-E0 tasks of the session and how many were "correct" (weak day, G6). */
export function sessionAccuracy(state: SessionState): { answers: number; correct: number } {
  let answers = 0;
  let correct = 0;
  for (const { task, result } of state.tasks) {
    if (result === null || !task.graded || result.answer === 'ungraded') continue;
    if (task.exercise === 'E0_FIRST_SOUND_PIC') continue;
    answers += 1;
    if (result.answer === 'correct') correct += 1;
  }
  return { answers, correct };
}

/**
 * E0 side path (G8): done when the last e0.doneSessions sessions that had E0 tasks reach
 * e0.doneAccuracy together over at least e0.doneMinAnswers answers.
 */
export function e0Status(
  sessions: readonly SessionRecord[],
  params: EngineParams,
): { done: boolean; sessionsWithE0: number; accuracy: number | null } {
  const withE0 = sessions
    .filter((s) => s.e0.total > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
  const last = withE0.slice(-params.e0.doneSessions);
  const total = last.reduce((n, s) => n + s.e0.total, 0);
  const correct = last.reduce((n, s) => n + s.e0.correct, 0);
  const accuracy = total === 0 ? null : correct / total;
  const done =
    last.length >= params.e0.doneSessions &&
    total >= params.e0.doneMinAnswers &&
    accuracy !== null &&
    accuracy >= params.e0.doneAccuracy;
  return { done, sessionsWithE0: withE0.length, accuracy };
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/stats.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  11 passed (11)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/stats.ts tests/engine/stats.test.ts
git commit -m "feat(engine): add answer statistics"
```


### Task 14: Prompts and required audio (G9, G10, G19, M4)

**Files:**
- Create: `src/engine/prompts.ts`
- Test: `tests/engine/prompts.test.ts`

Prompts are sequences of audio keys, never text (G19): phrase keys from Part A's
`src/content/phrases.ts` plus `ph:*`, `syl:*` and `word:*` keys. The E4 demo slides a continuant
into the vowel and plays only the syllable for a stop (G10); a closed syllable is built from its
open part and its final letter (M5). `requiredAudio` lists what a task needs (13.7); phonemes and,
under M4, E4 demo syllables need a parent recording. `canPlay` checks the injected
`AudioAvailability`.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/prompts.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ENGINE_PHRASES } from '../../src/content/phrases';
import {
  E4_PROMPT,
  E7_PROMPT,
  canPlay,
  e0Prompt,
  e1Prompt,
  e3Prompt,
  e4Demo,
  e6Prompt,
  findPrompt,
  itemAudioKey,
  letterIntroNeeds,
  phraseTextViolations,
  requiredAudio,
  syllableIntroNeeds,
} from '../../src/engine/prompts';
import type {
  AudioKey,
  AudioNeed,
  E4Task,
  E6Task,
  E7Task,
  ItemId,
  LetterDef,
  SyllableDef,
  TaskOption,
  WordDef,
} from '../../src/engine/types';
import { INDEX, PARAMS, allAudio, e0Task, e2Task, noAudio, recordedOnlyPhonemes } from './fixtures';

const letter = (id: `letter:${string}`): LetterDef => {
  const def = INDEX.letters.get(id);
  if (def === undefined) throw new Error(id);
  return def;
};
const syllable = (id: `syl:${string}`): SyllableDef => {
  const def = INDEX.syllables.get(id);
  if (def === undefined) throw new Error(id);
  return def;
};
const word = (id: `word:${string}`): WordDef => {
  const def = INDEX.words.get(id);
  if (def === undefined) throw new Error(id);
  return def;
};
const tile = (
  item: ItemId,
  text: string | null,
  audio: TaskOption['audio'] = null,
): TaskOption => ({
  item,
  text,
  image: null,
  audio,
});

const base = {
  id: 's1#0',
  index: 0,
  graded: true,
  isNew: false,
  introduces: null,
  step: null,
  scheduled: true,
  source: 'review',
  requiredAudio: [],
} as const;

function e4Task(overrides: Partial<E4Task> = {}): E4Task {
  return {
    ...base,
    exercise: 'E4_BLEND',
    target: 'syl:ma',
    prompt: [...E4_PROMPT],
    display: ['M', 'A', 'MA', 'MO'],
    parts: [tile('letter:m', 'M'), tile('letter:a', 'A')],
    demo: ['ph:m', 'ph:a', 'syl:ma'],
    question: {
      prompt: findPrompt('syl:ma'),
      options: [tile('syl:ma', 'MA'), tile('syl:mo', 'MO')],
      correctIndex: 0,
    },
    ...overrides,
  };
}

const r = (key: AudioKey): AudioNeed => ({ key, recordedOnly: true });
const g = (key: AudioKey): AudioNeed => ({ key, recordedOnly: false });

describe('itemAudioKey', () => {
  it('maps letters and phonemes to ph:*, syllables and words to themselves', () => {
    expect(itemAudioKey('letter:m', INDEX)).toBe('ph:m');
    expect(itemAudioKey('phon:k', INDEX)).toBe('ph:k');
    expect(itemAudioKey('syl:ma', INDEX)).toBe('syl:ma');
    expect(itemAudioKey('word:mis', INDEX)).toBe('word:mis');
  });

  it('throws for an unknown letter or phoneme', () => {
    expect(() => itemAudioKey('letter:q', INDEX)).toThrow(/unknown letter/);
    expect(() => itemAudioKey('phon:q', INDEX)).toThrow(/unknown phoneme/);
  });
});

describe('e4Demo (G10)', () => {
  it('slides continuant + vowel, plays only the syllable for a stop', () => {
    expect(e4Demo(syllable('syl:ma'), INDEX)).toEqual(['ph:m', 'ph:a', 'syl:ma']);
    expect(e4Demo(syllable('syl:ta'), INDEX)).toEqual(['syl:ta']);
  });

  it('builds a closed syllable from its open part and final letter (M5)', () => {
    expect(e4Demo(syllable('syl:lot'), INDEX)).toEqual(['syl:lo', 'syl:lot']);
    expect(e4Demo(syllable('syl:tam'), INDEX)).toEqual(['syl:ta', 'ph:m', 'syl:tam']);
  });
});

describe('prompts (G19: sequences of audio keys)', () => {
  it('E0 and E3 name the cue word between phrases', () => {
    expect(e0Prompt(word('word:kot'))).toEqual([
      'phr:posluchaj',
      'word:kot',
      'phr:na_jaka_gloske_zaczyna_sie_to_slowo',
    ]);
    expect(e3Prompt(word('word:mis'))).toEqual([
      'phr:to_jest',
      'word:mis',
      'phr:na_jaka_literke_zaczyna_sie_to_slowo',
    ]);
    expect(e3Prompt(word('word:lamy'))[0]).toBe('phr:to_sa');
  });

  it('E1 says the letter with or without its cue word', () => {
    expect(e1Prompt(letter('letter:m'), word('word:mis'))).toEqual([
      'phr:to_jest_literka',
      'ph:m',
      'phr:jak',
      'word:mis',
    ]);
    expect(e1Prompt(letter('letter:y'), null)).toEqual(['phr:to_jest_literka', 'ph:y']);
  });

  it('E2/E5, E4, E6 and E7 prompts', () => {
    expect(findPrompt('ph:a')).toEqual(['phr:gdzie_jest', 'ph:a']);
    expect(E4_PROMPT).toEqual(['phr:polacz_literki']);
    expect(e6Prompt(word('word:mama'))).toEqual(['phr:to_jest', 'word:mama', 'phr:uloz_to_slowo']);
    expect(e6Prompt(word('word:motyle'))[0]).toBe('phr:to_sa');
    expect(E7_PROMPT).toEqual(['phr:przeczytaj_i_pokaz_obrazek']);
  });
});

describe('requiredAudio (13.7)', () => {
  it('E2: the prompt, the phoneme recorded only', () => {
    expect(requiredAudio(e2Task(), INDEX, PARAMS)).toEqual([g('phr:gdzie_jest'), r('ph:a')]);
  });

  it('E0: the prompt and every option sound', () => {
    expect(requiredAudio(e0Task(), INDEX, PARAMS)).toEqual([
      g('phr:posluchaj'),
      g('word:kot'),
      g('phr:na_jaka_gloske_zaczyna_sie_to_slowo'),
      r('ph:k'),
      r('ph:l'),
    ]);
  });

  it('E3: the prompt and the letter sound for the feedback', () => {
    const task = {
      ...e2Task({ target: 'letter:m' }),
      exercise: 'E3_FIRST_LETTER' as const,
      cueWord: 'word:mis' as const,
      image: 'IMG_MIS',
      prompt: e3Prompt(word('word:mis')),
    };
    expect(requiredAudio(task, INDEX, PARAMS)).toEqual([
      g('phr:to_jest'),
      g('word:mis'),
      g('phr:na_jaka_literke_zaczyna_sie_to_slowo'),
      r('ph:m'),
    ]);
  });

  it('E4: demo syllables recorded only (M4); the stricter flag wins on duplicates', () => {
    expect(requiredAudio(e4Task(), INDEX, PARAMS)).toEqual([
      g('phr:polacz_literki'),
      r('ph:m'),
      r('ph:a'),
      r('syl:ma'),
      g('phr:gdzie_jest'),
    ]);
  });

  it('E4: generated syllables are fine when e4NeedsRecordedSyllable is off', () => {
    const params = { ...PARAMS, audio: { e4NeedsRecordedSyllable: false } };
    expect(requiredAudio(e4Task({ question: null }), INDEX, params)).toEqual([
      g('phr:polacz_literki'),
      r('ph:m'),
      r('ph:a'),
      g('syl:ma'),
    ]);
  });

  it('E5: the syllable may be generated', () => {
    const task = { ...e2Task({ target: 'syl:ma' }), exercise: 'E5_FIND_SYLLABLE' as const };
    expect(requiredAudio({ ...task, prompt: findPrompt('syl:ma') }, INDEX, PARAMS)).toEqual([
      g('phr:gdzie_jest'),
      g('syl:ma'),
    ]);
  });

  it('E6: the prompt and every tile sound (vowel parts are phonemes)', () => {
    const task: E6Task = {
      ...base,
      exercise: 'E6_BUILD_WORD',
      target: 'word:emu',
      prompt: e6Prompt(word('word:emu')),
      display: ['MU', 'E'],
      image: 'IMG_EMU',
      tiles: [tile('syl:mu', 'MU', 'syl:mu'), tile('letter:e', 'E', 'ph:e')],
      solution: [1, 0],
    };
    expect(requiredAudio(task, INDEX, PARAMS)).toEqual([
      g('phr:to_jest'),
      g('word:emu'),
      g('phr:uloz_to_slowo'),
      g('syl:mu'),
      r('ph:e'),
    ]);
  });

  it('E7: the prompt, the hint parts and the reward word', () => {
    const task: E7Task = {
      ...base,
      exercise: 'E7_READ_MATCH',
      target: 'word:lama',
      prompt: [...E7_PROMPT],
      display: ['LAMA'],
      text: 'LAMA',
      options: [
        { item: 'word:lama', text: null, image: 'IMG_LAMA', audio: null },
        { item: 'word:mata', text: null, image: 'IMG_MATA', audio: null },
        { item: 'word:emu', text: null, image: 'IMG_EMU', audio: null },
      ],
      correctIndex: 0,
      hint: ['syl:la', 'syl:ma'],
      reward: ['word:lama'],
    };
    expect(requiredAudio(task, INDEX, PARAMS)).toEqual([
      g('phr:przeczytaj_i_pokaz_obrazek'),
      g('syl:la'),
      g('syl:ma'),
      g('word:lama'),
    ]);
  });

  it('intro needs: E1 of a letter and E4 of a syllable', () => {
    expect(letterIntroNeeds(letter('letter:m'))).toEqual([g('phr:to_jest_literka'), r('ph:m')]);
    expect(syllableIntroNeeds(syllable('syl:tam'), INDEX, PARAMS)).toEqual([
      g('phr:polacz_literki'),
      r('syl:ta'),
      r('ph:m'),
      r('syl:tam'),
    ]);
  });
});

describe('canPlay', () => {
  const needs = [g('phr:gdzie_jest'), r('ph:a')];

  it('checks recordings for recorded-only needs and any file otherwise', () => {
    expect(canPlay(needs, allAudio)).toBe(true);
    expect(canPlay(needs, noAudio)).toBe(false);
    expect(canPlay(needs, recordedOnlyPhonemes)).toBe(true);
    expect(canPlay([r('syl:ma')], recordedOnlyPhonemes)).toBe(false);
    expect(canPlay([g('syl:ma')], recordedOnlyPhonemes)).toBe(true);
    expect(canPlay([], noAudio)).toBe(true);
  });
});

describe('phrases (G19)', () => {
  it('re-exports the G19 text rule of src/content/phrases.ts', () => {
    expect(phraseTextViolations('To jest literka M.')).toContain('standalone uppercase letter');
    expect(phraseTextViolations('Przeczytaj i pokaż obrazek.')).toEqual([]);
  });

  it('puts only phrase keys that have a text in ENGINE_PHRASES into prompts', () => {
    const mis = INDEX.words.get('word:mis');
    const lamy = INDEX.words.get('word:lamy');
    const letterM = INDEX.letters.get('letter:m');
    if (mis === undefined || lamy === undefined || letterM === undefined)
      throw new Error('fixture');
    const keys = [
      ...e0Prompt(mis),
      ...e1Prompt(letterM, mis),
      ...findPrompt('ph:m'),
      ...e3Prompt(mis),
      ...e3Prompt(lamy),
      ...E4_PROMPT,
      ...e6Prompt(lamy),
      ...E7_PROMPT,
    ].filter((key) => key.startsWith('phr:'));
    expect(keys.length).toBeGreaterThan(8);
    for (const key of keys) expect(Object.keys(ENGINE_PHRASES), key).toContain(key);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/prompts.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/prompts.test.ts` with `Error: Cannot find module '../../src/engine/prompts' imported from …/tests/engine/prompts.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/prompts.ts`:

```ts
import type { EnginePhraseKey } from '../content/phrases';
import { isLetterId, isPhonemeId, isSyllableId } from './ids';
import type {
  AudioAvailability,
  AudioKey,
  AudioNeed,
  ContentIndex,
  EngineParams,
  ItemId,
  LetterDef,
  SyllableDef,
  Task,
  WordDef,
} from './types';

/**
 * Phrase keys and the G19 text rule live with the phrase texts in src/content/phrases.ts (one
 * module that a Node script can read in Etap 3). The engine only ever puts keys into prompts.
 */
export { phraseTextViolations } from '../content/phrases';
export type { EnginePhraseKey } from '../content/phrases';

/** Audio key of an item's own sound: letter / phoneme -> ph:x, syllable -> syl:x, word -> word:x. */
export function itemAudioKey(item: ItemId, index: ContentIndex): AudioKey {
  if (isLetterId(item)) {
    const letter = index.letters.get(item);
    if (letter === undefined) throw new Error(`unknown letter ${item}`);
    return `ph:${letter.phoneme}`;
  }
  if (isPhonemeId(item)) {
    const phoneme = index.phonemes.get(item);
    if (phoneme === undefined) throw new Error(`unknown phoneme ${item}`);
    return `ph:${phoneme.phoneme}`;
  }
  return item;
}

/**
 * E4 demo (G10). Open syllable with a continuant consonant: ph:c, ph:v, syl:cv. With a stop
 * (P T K B D G C): syl:cv only. Closed syllable: syl:open, ph:final (continuant final only),
 * syl:closed.
 */
export function e4Demo(syllable: SyllableDef, index: ContentIndex): AudioKey[] {
  const [first, second] = syllable.blend;
  const keys: AudioKey[] = [];
  if (syllable.kind === 'open') {
    const consonant = isLetterId(first) ? index.letters.get(first) : undefined;
    const vowel = isLetterId(second) ? index.letters.get(second) : undefined;
    if (consonant?.continuant === true && vowel !== undefined) {
      keys.push(`ph:${consonant.phoneme}`, `ph:${vowel.phoneme}`);
    }
  } else {
    if (isSyllableId(first)) keys.push(first);
    const final = isLetterId(second) ? index.letters.get(second) : undefined;
    if (final?.continuant === true) keys.push(`ph:${final.phoneme}`);
  }
  keys.push(syllable.id);
  return keys;
}

const thisIs = (word: WordDef): EnginePhraseKey =>
  word.number === 'pl' ? 'phr:to_sa' : 'phr:to_jest';

/** E0: "Posłuchaj." + the cue word + "Na jaką głoskę zaczyna się to słowo?" */
export function e0Prompt(cue: WordDef): AudioKey[] {
  return ['phr:posluchaj', cue.id, 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'];
}

/** E1: "To jest literka" + ph:x, then "jak" + the cue word when a cue is given. */
export function e1Prompt(letter: LetterDef, cue: WordDef | null): AudioKey[] {
  const intro: AudioKey[] = ['phr:to_jest_literka', `ph:${letter.phoneme}`];
  return cue === null ? intro : [...intro, 'phr:jak', cue.id];
}

/** E2, E5 and the E4 question: "Gdzie jest" + the target's sound. */
export function findPrompt(target: AudioKey): AudioKey[] {
  return ['phr:gdzie_jest', target];
}

/** E3: "To jest / To są" + the cue word + "Na jaką literkę zaczyna się to słowo?" */
export function e3Prompt(cue: WordDef): AudioKey[] {
  return [thisIs(cue), cue.id, 'phr:na_jaka_literke_zaczyna_sie_to_slowo'];
}

export const E4_PROMPT: readonly AudioKey[] = ['phr:polacz_literki'];

/** E6: "To jest / To są" + the word + "Ułóż to słowo." */
export function e6Prompt(word: WordDef): AudioKey[] {
  return [thisIs(word), word.id, 'phr:uloz_to_slowo'];
}

/** E7: no word audio before the answer (SPEC §4). */
export const E7_PROMPT: readonly AudioKey[] = ['phr:przeczytaj_i_pokaz_obrazek'];

/** Every ph:* key needs a parent recording (G9); everything else may be a generated file. */
function need(key: AudioKey): AudioNeed {
  return { key, recordedOnly: key.startsWith('ph:') };
}

/** Removes repeated keys, keeping the first position and the stricter flag. */
export function dedupeNeeds(needs: readonly AudioNeed[]): AudioNeed[] {
  const out = new Map<AudioKey, AudioNeed>();
  for (const n of needs) {
    const seen = out.get(n.key);
    if (seen === undefined || (n.recordedOnly && !seen.recordedOnly)) out.set(n.key, n);
  }
  return [...out.values()];
}

/** M4: with audio.e4NeedsRecordedSyllable every syllable of the slide is a parent recording. */
function demoNeeds(demo: readonly AudioKey[], params: EngineParams): AudioNeed[] {
  return demo.map((key) =>
    key.startsWith('syl:')
      ? { key, recordedOnly: params.audio.e4NeedsRecordedSyllable }
      : need(key),
  );
}

/** Everything a task needs to be playable (13.7), deduplicated, in first-use order. */
export function requiredAudio(task: Task, index: ContentIndex, params: EngineParams): AudioNeed[] {
  const needs = task.prompt.map(need);
  switch (task.exercise) {
    case 'E0_FIRST_SOUND_PIC':
      for (const option of task.options) if (option.audio !== null) needs.push(need(option.audio));
      break;
    case 'E3_FIRST_LETTER':
      needs.push(need(itemAudioKey(task.target, index)));
      break;
    case 'E4_BLEND':
      needs.push(...demoNeeds(task.demo, params));
      if (task.question !== null) needs.push(...task.question.prompt.map(need));
      break;
    case 'E6_BUILD_WORD':
      for (const tile of task.tiles) if (tile.audio !== null) needs.push(need(tile.audio));
      break;
    case 'E7_READ_MATCH':
      needs.push(...task.hint.map(need), ...task.reward.map(need));
      break;
    case 'E1_INTRO_LETTER':
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE':
      break;
  }
  return dedupeNeeds(needs);
}

/** Audio the E1 intro of a letter needs (§6.5: a step never selects a letter it cannot introduce). */
export function letterIntroNeeds(letter: LetterDef): AudioNeed[] {
  return e1Prompt(letter, null).map(need);
}

/** Audio the E4 intro of a syllable needs: the prompt and the demo (§6.5, M4). */
export function syllableIntroNeeds(
  syllable: SyllableDef,
  index: ContentIndex,
  params: EngineParams,
): AudioNeed[] {
  return dedupeNeeds([...E4_PROMPT.map(need), ...demoNeeds(e4Demo(syllable, index), params)]);
}

export function canPlay(needs: readonly AudioNeed[], audio: AudioAvailability): boolean {
  return needs.every((n) => (n.recordedOnly ? audio.isRecorded(n.key) : audio.has(n.key)));
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/prompts.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  19 passed (19)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/prompts.ts tests/engine/prompts.test.ts
git commit -m "feat(engine): add prompts and required audio"
```


### Task 15: Program: steps, unlock gate, brake, weak day, end of the adventure, word availability (G6, G7, G8, M6, Z4)

**Files:**
- Create: `src/engine/program.ts`
- Test: `tests/engine/program.test.ts`

Step status (a consonant step starts with its first syllable, so a parent-known letter alone
does not start it), the D5 unlock gate with the R3 bootstrap, the brake, the G6 weak day, the end of
the adventure (M6) and the checkpoint decision with its fixed order of refusals: extra session,
new material already today, end of the adventure, brake, weak day, gate (new steps only), missing
audio, no room. Also word availability (G7) and the G9 parent-panel list of missing recordings.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/program.test.ts`:

```ts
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
} from '../../src/engine/program';
import type { CheckpointInput, ItemProgress, ProgressMap } from '../../src/engine/types';
import {
  CONTENT,
  INDEX,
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
    expect(status.nextStep?.introducedSyllables).toEqual(['syl:ma']);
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

  it('refuses a second new-material session on the same day (new or continued step)', () => {
    for (const today of [
      sessionRecord({ newStep: 'step:u' }),
      sessionRecord({ continuedStep: 'step:m', endedAt: null }),
    ]) {
      expect(decideNewMaterial(input({ todaySessions: [today] })).decision).toEqual({
        kind: 'none',
        reason: 'alreadyToday',
      });
    }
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
      pacing: { ...PARAMS.pacing, closedPerSession: { short: 1, normal: 1 } },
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
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/program.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/program.test.ts` with `Error: Cannot find module '../../src/engine/program' imported from …/tests/engine/program.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/program.ts`:

```ts
import { daysBetween } from './dates';
import { itemLevel } from './ids';
import { progressRecords } from './leitner';
import { canPlay, dedupeNeeds, letterIntroNeeds, syllableIntroNeeds } from './prompts';
import { firstAttemptStats } from './stats';
import type {
  AudioAvailability,
  AudioNeed,
  CheckpointInput,
  CheckpointResult,
  ContentIndex,
  EngineParams,
  GateItemReport,
  GateReport,
  ItemId,
  LevelId,
  LocalDate,
  NewMaterialRefusal,
  ProgramStatus,
  ProgressMap,
  StepStatus,
  WordId,
} from './types';

const introduced = (progress: ProgressMap, id: ItemId): boolean => progress[id] !== undefined;

/**
 * Step status (§6.1). Vowel step: started = complete = letter introduced. Consonant step: started
 * once a family syllable is introduced (a parent-known letter alone does not start it), complete
 * with the letter and every syllable. Closed step: started / complete by its syllables.
 */
export function programStatus(index: ContentIndex, progress: ProgressMap): ProgramStatus {
  const steps: StepStatus[] = index.content.steps.map((step) => {
    const introducedSyllables = step.syllables.filter((s) => introduced(progress, s));
    const letterIn = step.letter === null || introduced(progress, step.letter);
    return {
      step,
      complete: letterIn && introducedSyllables.length === step.syllables.length,
      started: step.kind === 'vowel' ? letterIn : introducedSyllables.length > 0,
      introducedSyllables,
    };
  });
  const nextStep = steps.find((s) => !s.complete) ?? null;
  let currentLevel: LevelId | null = null;
  for (const s of steps) if (s.started) currentLevel = s.step.level;
  return {
    steps,
    nextStep,
    continuation: nextStep?.started ?? false,
    currentLevel,
    adventureComplete: nextStep === null,
  };
}

/**
 * D5 unlock gate. Gate items: introduced letters and syllables of `level`. An item passes with
 * >= minFirstAttempts first attempts in the window, >= minAccuracy of them correct and >=
 * minCorrectDays correct days; a parent-known item passes until it has minFirstAttempts graded
 * answers. Bootstrap: passes while fewer than bootstrapLetters letters are introduced.
 */
export function evaluateGate(
  index: ContentIndex,
  progress: ProgressMap,
  level: LevelId | null,
  params: EngineParams,
): GateReport {
  const records = progressRecords(progress);
  const letters = records.filter((p) => p.kind === 'letter').length;
  if (level === null || letters < params.unlock.bootstrapLetters) {
    return { level, passed: true, bootstrap: true, items: [] };
  }
  const u = params.unlock;
  const items: GateItemReport[] = records
    .filter(
      (p) => (p.kind === 'letter' || p.kind === 'syllable') && itemLevel(index, p.id) === level,
    )
    .map((p) => {
      const stats = firstAttemptStats(p, params);
      const exempt = p.introducedBy === 'parent' && p.gradedCount < u.minFirstAttempts;
      const pass =
        exempt ||
        (stats.count >= u.minFirstAttempts &&
          stats.accuracy >= u.minAccuracy &&
          p.correctDays.length >= u.minCorrectDays);
      return {
        id: p.id,
        firstAttempts: stats.count,
        accuracy: stats.accuracy,
        correctDays: p.correctDays.length,
        pass,
      };
    });
  return { level, passed: items.every((i) => i.pass), bootstrap: false, items };
}

/** D5 brake: introduced items of brake.kinds in box 0 that have at least one graded answer. */
export function countBrakeItems(progress: ProgressMap, params: EngineParams): number {
  return progressRecords(progress).filter(
    (p) => params.brake.kinds.includes(p.kind) && p.box === 0 && p.gradedCount > 0,
  ).length;
}

/** Glyphs the child may see: the glyphs of introduced letters (13.4). */
export function introducedGlyphs(index: ContentIndex, progress: ProgressMap): ReadonlySet<string> {
  const glyphs = new Set<string>();
  for (const letter of index.content.letters) {
    if (introduced(progress, letter.id)) glyphs.add(letter.glyph);
  }
  return glyphs;
}

/**
 * G7: reading words whose every grapheme is an introduced letter and every part is introduced,
 * the latest of those introductions at least words.delayDays days before today.
 */
export function availableWords(
  index: ContentIndex,
  progress: ProgressMap,
  today: LocalDate,
  params: EngineParams,
): WordId[] {
  const out: WordId[] = [];
  for (const word of index.content.words) {
    if (word.role !== 'reading') continue;
    const needed: ItemId[] = [...word.parts];
    let known = true;
    for (const grapheme of word.graphemes) {
      const letter = index.lettersByGlyph.get(grapheme);
      if (letter === undefined) known = false;
      else needed.push(letter.id);
    }
    if (!known) continue;
    let latest: LocalDate | null = null;
    for (const id of needed) {
      const p = progress[id];
      if (p === undefined) {
        known = false;
        break;
      }
      if (latest === null || p.introducedAt > latest) latest = p.introducedAt;
    }
    if (!known || latest === null) continue;
    if (daysBetween(latest, today) >= params.words.delayDays) out.push(word.id);
  }
  return out;
}

/**
 * G6 / D5 checkpoint decision (§6.5). The first refusal wins: extra session, new material already
 * today, end of the adventure, brake, weak day, gate (new steps only), missing audio, no room.
 */
export function decideNewMaterial(input: CheckpointInput): CheckpointResult {
  const { index, params, progress, audio } = input;
  const status = programStatus(index, progress);
  const gate = evaluateGate(index, progress, status.currentLevel, params);
  const box0Items = countBrakeItems(progress, params);
  const weakDay =
    input.answers >= params.weakDay.minAnswers &&
    input.correct / input.answers < params.weakDay.minAccuracy;
  const base = {
    atTaskIndex: input.atTaskIndex,
    answers: input.answers,
    correct: input.correct,
    weakDay,
    box0Items,
    gate,
  };
  const none = (reason: NewMaterialRefusal): CheckpointResult => ({
    ...base,
    decision: { kind: 'none', reason },
  });
  if (input.kind === 'extra') return none('extraSession');
  const withNewMaterial = input.todaySessions.filter(
    (s) => s.newStep !== null || s.continuedStep !== null,
  ).length;
  if (withNewMaterial >= params.pacing.maxNewStepsPerDay) return none('alreadyToday');
  const next = status.nextStep;
  if (next === null) return none('adventureComplete');
  if (box0Items > params.brake.maxBox0Items) return none('brake');
  if (weakDay) return none('weakDay');
  if (!status.continuation && !gate.passed) return none('gate');

  const step = next.step;
  const pacing = params.pacing;
  const maxSyllables =
    step.kind === 'closed'
      ? pacing.closedPerSession[input.length]
      : status.continuation
        ? pacing.familyLaterSession[input.length]
        : pacing.familyFirstSession[input.length];
  const items: ItemId[] = [];
  if (step.letter !== null && !introduced(progress, step.letter)) {
    const letter = index.letters.get(step.letter);
    if (letter === undefined || !canPlay(letterIntroNeeds(letter), audio)) {
      return none('missingAudio');
    }
    items.push(step.letter);
  }
  let syllables = 0;
  for (const id of step.syllables) {
    if (syllables >= maxSyllables) break;
    if (introduced(progress, id)) continue;
    const syllable = index.syllables.get(id);
    // keep the family order: stop at the first syllable whose E4 cannot be played
    if (syllable === undefined || !canPlay(syllableIntroNeeds(syllable, index, params), audio)) {
      break;
    }
    items.push(id);
    syllables += 1;
  }
  // a consonant or closed step never starts or continues on its letter alone
  if (items.length === 0 || (step.kind !== 'vowel' && syllables === 0)) {
    return none('missingAudio');
  }
  if (input.slotsLeft < pacing.minSlotsForNewStep) return none('noRoom');
  return {
    ...base,
    decision: {
      kind: status.continuation ? 'continueStep' : 'newStep',
      step: step.id,
      items,
    },
  };
}

/**
 * G9 parent panel: what is missing now, in program order, to run the E0 side path (while it is
 * not done) and to introduce the next `steps` incomplete steps: the E1 needs of each letter and
 * the E4 needs of each syllable not introduced yet (the same needs decideNewMaterial checks).
 */
export function missingAudioForNextSteps(
  index: ContentIndex,
  progress: ProgressMap,
  audio: AudioAvailability,
  params: EngineParams,
  e0Done: boolean,
  steps: number,
): AudioNeed[] {
  const needs: AudioNeed[] = [];
  if (!e0Done) {
    for (const phoneme of index.content.phonemes) {
      needs.push({ key: `ph:${phoneme.phoneme}`, recordedOnly: true });
      for (const cue of phoneme.cueWords) needs.push({ key: cue, recordedOnly: false });
    }
  }
  const pending = programStatus(index, progress)
    .steps.filter((s) => !s.complete)
    .slice(0, steps);
  for (const { step } of pending) {
    const letter = step.letter === null ? undefined : index.letters.get(step.letter);
    if (letter !== undefined && !introduced(progress, letter.id)) {
      needs.push(...letterIntroNeeds(letter));
    }
    for (const id of step.syllables) {
      const syllable = index.syllables.get(id);
      if (syllable !== undefined && !introduced(progress, id)) {
        needs.push(...syllableIntroNeeds(syllable, index, params));
      }
    }
  }
  return dedupeNeeds(needs).filter((n) => !canPlay([n], audio));
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/program.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  39 passed (39)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/program.ts tests/engine/program.test.ts
git commit -m "feat(engine): add program status, unlock gate, brake and new-material decision"
```


### Task 16: Exercise eligibility (G4, G8, G16)

**Files:**
- Create: `src/engine/eligibility.ts`
- Test: `tests/engine/eligibility.test.ts`

G4 / G8 / G16 item-to-exercise mapping: E0 for phonemes until the side path is done; E2 (and E3
when a cue word can be played) for letters; E5 (and E4 while in box 0-1, never in the block,
warm-up, easy or ending tasks) for syllables; E6 for multi-part words and E7 for e7Eligible words
(a multi-part word only after the day it was introduced; at least 3 pictures available). E7 comes
first from word box 2 (`words.e7PreferredFromBox`); below it, E7 is the second choice after E6,
and the only one for a one-part word (KOT, DOM). Words get no E6 or E7 in warm-up, easy and ending
tasks.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/eligibility.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { e7PictureCount, exercisesFor } from '../../src/engine/eligibility';
import type { EngineParams, ItemProgress } from '../../src/engine/types';
import {
  M_FAMILY,
  PARAMS,
  TODAY,
  VOWEL_IDS,
  audioWithout,
  item,
  masteredItem,
  progressOf,
  viewOf,
} from './fixtures';

/** Vowels, M, the M family, L and LA: LAMA, LAMY and EMU are available (3 E7 pictures). */
const READING: readonly ItemProgress[] = [
  ...VOWEL_IDS.map((id) => masteredItem(id)),
  masteredItem('letter:m'),
  ...M_FAMILY.map((id) => masteredItem(id)),
  masteredItem('letter:l'),
  masteredItem('syl:la'),
];

describe('exercisesFor: letters', () => {
  const view = viewOf(progressOf(...READING));

  it('offers E2 then E3 when the letter has an E3 cue word with audio', () => {
    expect(exercisesFor('letter:m', view, 'review')).toEqual(['E2_FIND_LETTER', 'E3_FIRST_LETTER']);
  });

  it('offers only E2 for Y (no cue word) and when no cue word can be played', () => {
    expect(exercisesFor('letter:y', view, 'review')).toEqual(['E2_FIND_LETTER']);
    const silent = viewOf(progressOf(...READING), { audio: audioWithout('word:emu') });
    expect(exercisesFor('letter:e', view, 'review')).toEqual(['E2_FIND_LETTER', 'E3_FIRST_LETTER']);
    expect(exercisesFor('letter:e', silent, 'review')).toEqual(['E2_FIND_LETTER']);
  });

  it('offers only E2 for warm-up, easy and ending tasks', () => {
    for (const purpose of ['warmup', 'easy', 'ending'] as const) {
      expect(exercisesFor('letter:m', view, purpose)).toEqual(['E2_FIND_LETTER']);
    }
  });
});

describe('exercisesFor: syllables', () => {
  const at = (box: ItemProgress['box']) => viewOf(progressOf(item('syl:ma', { box })));

  it('adds E4 to reviews while the syllable is in box 0 or 1', () => {
    expect(exercisesFor('syl:ma', at(1), 'review')).toEqual(['E5_FIND_SYLLABLE', 'E4_BLEND']);
    expect(exercisesFor('syl:ma', at(0), 'consolidate')).toEqual(['E5_FIND_SYLLABLE', 'E4_BLEND']);
    expect(exercisesFor('syl:ma', at(2), 'review')).toEqual(['E5_FIND_SYLLABLE']);
  });

  it('keeps E4 out of block practice, warm-up, easy and ending tasks', () => {
    for (const purpose of ['new', 'warmup', 'easy', 'ending'] as const) {
      expect(exercisesFor('syl:ma', at(0), purpose)).toEqual(['E5_FIND_SYLLABLE']);
    }
  });
});

describe('exercisesFor: words (G4)', () => {
  it('counts distinct pictures of available e7Eligible words', () => {
    expect(e7PictureCount(viewOf(progressOf(...READING)))).toBe(3);
    expect(e7PictureCount(viewOf(progressOf(...READING.slice(0, -1))))).toBe(1);
  });

  it('gives a multi-part word E6 on its first appearance', () => {
    const view = viewOf(progressOf(...READING));
    expect(exercisesFor('word:mama', view, 'firstWord')).toEqual(['E6_BUILD_WORD']);
    expect(exercisesFor('word:lama', view, 'firstWord')).toEqual(['E6_BUILD_WORD']);
  });

  it('prefers E7 for an e7Eligible word from box 2, after the day it first appeared', () => {
    const seen = (box: ItemProgress['box'], introducedAt = '2027-01-10') =>
      viewOf(progressOf(...READING, item('word:lama', { box, introducedAt })));
    expect(exercisesFor('word:lama', seen(2), 'review')).toEqual([
      'E7_READ_MATCH',
      'E6_BUILD_WORD',
    ]);
    expect(exercisesFor('word:lama', seen(1), 'review')).toEqual([
      'E6_BUILD_WORD',
      'E7_READ_MATCH',
    ]);
    expect(exercisesFor('word:lama', seen(2, TODAY), 'review')).toEqual(['E6_BUILD_WORD']);
    const early: EngineParams = { ...PARAMS, words: { ...PARAMS.words, e7PreferredFromBox: 1 } };
    expect(exercisesFor('word:lama', { ...seen(1), params: early }, 'review')).toEqual([
      'E7_READ_MATCH',
      'E6_BUILD_WORD',
    ]);
  });

  it('never gives E7 to a word that is not e7Eligible', () => {
    const view = viewOf(progressOf(...READING, item('word:mama', { box: 3 })));
    expect(exercisesFor('word:mama', view, 'review')).toEqual(['E6_BUILD_WORD']);
  });

  it('gives a single-part word E7 only when 3 E7 pictures exist', () => {
    const lot = [masteredItem('letter:t'), masteredItem('syl:lo'), masteredItem('syl:lot')];
    expect(exercisesFor('word:lot', viewOf(progressOf(...READING, ...lot)), 'firstWord')).toEqual([
      'E7_READ_MATCH',
    ]);
    const few = [...VOWEL_IDS.map((id) => masteredItem(id)), masteredItem('letter:l'), ...lot];
    expect(exercisesFor('word:lot', viewOf(progressOf(...few)), 'firstWord')).toEqual([]);
  });

  it('never targets cue words or words in easy tasks', () => {
    const view = viewOf(progressOf(...READING));
    expect(exercisesFor('word:mis', view, 'review')).toEqual([]);
    expect(exercisesFor('word:mama', view, 'ending')).toEqual([]);
  });
});

describe('exercisesFor: phonemes (G8 side path)', () => {
  it('offers E0 until the side path is done', () => {
    expect(exercisesFor('phon:k', viewOf({}), 'e0')).toEqual(['E0_FIRST_SOUND_PIC']);
    expect(exercisesFor('phon:k', viewOf({}, { e0Done: true }), 'e0')).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/eligibility.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/eligibility.test.ts` with `Error: Cannot find module '../../src/engine/eligibility' imported from …/tests/engine/eligibility.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/eligibility.ts`:

```ts
import { isLetterId, isPhonemeId, isSyllableId } from './ids';
import { availableWords } from './program';
import type { ExerciseId, ItemId, PlanningView, TaskSource } from './types';

/** Warm-up, easy and ending tasks: E2 / E5 only (SPEC §5.1: success first, easy end). */
const EASY_SOURCES: ReadonlySet<TaskSource> = new Set(['warmup', 'easy', 'ending']);

/** G4: number of distinct pictures among the available e7Eligible words. */
export function e7PictureCount(view: PlanningView): number {
  const pictures = new Set<string>();
  for (const id of availableWords(view.index, view.progress, view.today, view.params)) {
    const word = view.index.words.get(id);
    if (word?.e7Eligible === true) pictures.add(word.image);
  }
  return pictures.size;
}

/**
 * G4 / G8 / G16: exercises that can target an introduced item now, best first. Intros do not
 * come through here (E1 for a letter, E4 for a syllable). Whether a task can really be built
 * (distractors, pictures, audio) is decided by buildTask.
 */
export function exercisesFor(item: ItemId, view: PlanningView, purpose: TaskSource): ExerciseId[] {
  const progress = view.progress[item];
  const easy = EASY_SOURCES.has(purpose);
  if (isPhonemeId(item)) return view.e0Done ? [] : ['E0_FIRST_SOUND_PIC'];
  if (isLetterId(item)) {
    const cues = view.index.e3CueWords.get(item) ?? [];
    const e3 = !easy && cues.some((cue) => view.audio.has(cue));
    return e3 ? ['E2_FIND_LETTER', 'E3_FIRST_LETTER'] : ['E2_FIND_LETTER'];
  }
  if (isSyllableId(item)) {
    const e4 = progress !== undefined && progress.box <= 1 && !easy && purpose !== 'new';
    return e4 ? ['E5_FIND_SYLLABLE', 'E4_BLEND'] : ['E5_FIND_SYLLABLE'];
  }
  const word = view.index.words.get(item);
  if (word === undefined || word.role !== 'reading' || easy) return [];
  const multiPart = word.parts.length >= 2;
  const seenBefore = progress !== undefined && progress.introducedAt < view.today;
  const e7 =
    word.e7Eligible &&
    (seenBefore || !multiPart) &&
    e7PictureCount(view) >= view.params.words.e7MinWords;
  const out: ExerciseId[] = [];
  const preferE7 = progress !== undefined && progress.box >= view.params.words.e7PreferredFromBox;
  if (e7 && preferE7) out.push('E7_READ_MATCH');
  if (multiPart) out.push('E6_BUILD_WORD');
  if (e7 && !out.includes('E7_READ_MATCH')) out.push('E7_READ_MATCH');
  return out;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/eligibility.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  12 passed (12)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/eligibility.ts tests/engine/eligibility.test.ts
git commit -m "feat(engine): add exercise eligibility"
```


### Task 17: Distractors (G12, G13, G29, §4, §5.3)

**Files:**
- Create: `src/engine/distractors.ts`
- Test: `tests/engine/distractors.test.ts`

Options for choice tasks: introduced items of the target's kind (E0: recorded phonemes), never
the same text, never G12 look-alikes (C/G, CA/GA) unless both are mastered, at most one item new
today among all options (§4, "never two new at once"), confused partners first in reviews (§5.3),
the correct position never at a blocked position (G13: the planner blocks a position after 2 tasks
in a row used it, decision 33), the E6 extra tile from word box 2 (G29) and the E7 picture
distractors: `options.e7` - 1 of them, distinct pictures and stems, never two words of a content
`pictureConflicts` pair (G14: RYBA and REKINY), a matching first syllable or grapheme where the
curriculum has one (G13, decision 15).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/distractors.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/index';
import {
  chooseDistractors,
  chooseE7Distractors,
  chooseExtraTile,
  placeCorrect,
} from '../../src/engine/distractors';
import { createRng } from '../../src/engine/rng';
import type {
  EngineParams,
  ItemId,
  ItemProgress,
  OptionRequest,
  PlanningView,
} from '../../src/engine/types';
import {
  CONTENT,
  INDEX,
  M_FAMILY,
  PARAMS,
  VOWEL_IDS,
  audioWithout,
  item,
  masteredItem,
  progressOf,
  viewOf,
} from './fixtures';

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);

function request(target: ItemId, overrides: Partial<OptionRequest> = {}): OptionRequest {
  return {
    target,
    noNewOptions: false,
    count: 2,
    preferConfused: false,
    exclude: new Set(),
    ...overrides,
  };
}

const pick = (req: OptionRequest, view: PlanningView, seed = 1) =>
  chooseDistractors(req, view, createRng(seed));

const learned = (...ids: ItemId[]): ItemProgress[] => ids.map((id) => item(id, { box: 2 }));
const view = (...items: ItemProgress[]) => viewOf(progressOf(...items));

describe('chooseDistractors: pool', () => {
  it('has no distractor for the first vowel', () => {
    expect(pick(request('letter:a'), view(...learned('letter:a')))).toBeNull();
  });

  it('pairs the second vowel with the first', () => {
    expect(pick(request('letter:o'), view(...learned('letter:a', 'letter:o')))).toEqual([
      'letter:o',
      'letter:a',
    ]);
  });

  it('uses introduced items only and returns fewer options when the pool is small', () => {
    const v = view(...learned('letter:a', 'letter:o', 'letter:u'));
    for (const seed of SEEDS) {
      const ids = pick(request('letter:a', { count: 4 }), v, seed);
      expect(ids?.slice().sort()).toEqual(['letter:a', 'letter:o', 'letter:u']);
    }
  });

  it('returns exactly the requested count when the pool allows it', () => {
    const v = view(...learned(...VOWEL_IDS, 'letter:m', 'letter:l'));
    expect(pick(request('letter:m', { count: 4 }), v)).toHaveLength(4);
    expect(pick(request('letter:m', { count: 3 }), v)).toHaveLength(3);
  });

  it('never offers two tiles with the same text', () => {
    const ma = INDEX.syllables.get('syl:ma');
    if (ma === undefined) throw new Error('fixture without MA');
    const index = indexContent({
      ...CONTENT,
      syllables: [...CONTENT.syllables, { ...ma, id: 'syl:ma-bis' }],
    });
    const v = viewOf(progressOf(...learned('syl:ma', 'syl:ma-bis', 'syl:mo')), { index });
    for (const seed of SEEDS) {
      expect(pick(request('syl:ma', { count: 3 }), v, seed)).toEqual(['syl:ma', 'syl:mo']);
    }
  });

  it('skips excluded items', () => {
    const v = view(...learned('letter:a', 'letter:o', 'letter:u'));
    const exclude = new Set<ItemId>(['letter:o']);
    expect(pick(request('letter:a', { count: 3, exclude }), v)).toEqual(['letter:a', 'letter:u']);
  });

  it('builds E0 options from recorded phonemes, met or not', () => {
    expect(
      pick(request('phon:k', { count: 3 }), viewOf({}))
        ?.slice()
        .sort(),
    ).toEqual(['phon:k', 'phon:l', 'phon:m']);
    const v = viewOf({}, { audio: audioWithout('ph:l') });
    expect(pick(request('phon:k', { count: 3 }), v)).toEqual(['phon:k', 'phon:m']);
  });
});

describe('chooseDistractors: never two new at once (§4)', () => {
  const items = learned('letter:a', 'letter:o', 'letter:m', 'letter:l');
  const newToday = new Set<ItemId>(['letter:m', 'letter:l']);

  it('offers no new-today option for a new target', () => {
    const v = viewOf(progressOf(...items), { newToday });
    for (const seed of SEEDS) {
      expect(pick(request('letter:m', { count: 4 }), v, seed)).not.toContain('letter:l');
    }
  });

  it('offers no new-today option when noNewOptions is set (warm-up, easy, ending, intro)', () => {
    const v = viewOf(progressOf(...items), { newToday });
    for (const seed of SEEDS) {
      const ids = pick(request('letter:a', { count: 4, noNewOptions: true }), v, seed);
      expect(ids).toEqual(['letter:a', 'letter:o']);
    }
  });

  it('allows one new-today option next to an old target', () => {
    const v = viewOf(progressOf(...items), { newToday });
    for (const seed of SEEDS) {
      const ids = pick(request('letter:a', { count: 4 }), v, seed) ?? [];
      expect(ids).toHaveLength(3);
      expect(ids.filter((id) => newToday.has(id))).toHaveLength(1);
    }
  });

  it('does not apply to E0, whose options are sounds', () => {
    const v = viewOf({}, { newToday: new Set<ItemId>(['phon:k', 'phon:l', 'phon:m']) });
    expect(pick(request('phon:k', { count: 3 }), v)).toHaveLength(3);
  });
});

describe('chooseDistractors: look-alikes (G12)', () => {
  it('keeps C and G apart while either is learning', () => {
    const v = view(...learned('letter:a', 'letter:o', 'letter:c', 'letter:g'));
    for (const seed of SEEDS) {
      expect(pick(request('letter:c', { count: 4 }), v, seed)).not.toContain('letter:g');
    }
  });

  it('allows C with G once both are mastered', () => {
    const v = view(
      ...learned('letter:a', 'letter:o'),
      masteredItem('letter:c'),
      masteredItem('letter:g'),
    );
    expect(pick(request('letter:c', { count: 4 }), v)).toContain('letter:g');
  });

  it('keeps CA and GA apart while either is learning, and allows them when mastered', () => {
    const others = learned('syl:ma', 'syl:mo');
    const learning = view(...others, ...learned('syl:ca', 'syl:ga'));
    for (const seed of SEEDS) {
      expect(pick(request('syl:ca', { count: 4 }), learning, seed)).not.toContain('syl:ga');
    }
    const mastered = view(...others, masteredItem('syl:ca'), masteredItem('syl:ga'));
    expect(pick(request('syl:ca', { count: 4 }), mastered)).toContain('syl:ga');
  });
});

describe('chooseDistractors: ranking', () => {
  const letters = learned(...VOWEL_IDS, 'letter:m', 'letter:l');
  const confusions = new Map<ItemId, ReadonlyMap<ItemId, number>>([
    ['letter:a', new Map<ItemId, number>([['letter:y', 2]])],
  ]);

  it('puts the confused partner first in reviews (§5.3)', () => {
    const v = viewOf(progressOf(...letters), { confusions });
    for (const seed of SEEDS) {
      expect(pick(request('letter:a', { preferConfused: true }), v, seed)).toEqual([
        'letter:a',
        'letter:y',
      ]);
    }
  });

  it('ignores confusions for new targets and when not asked', () => {
    const fresh = viewOf(progressOf(...letters), {
      confusions,
      newToday: new Set<ItemId>(['letter:a']),
    });
    const plain = viewOf(progressOf(...letters), { confusions });
    const partners = (v: PlanningView, preferConfused: boolean) =>
      new Set(SEEDS.map((seed) => pick(request('letter:a', { preferConfused }), v, seed)?.[1]));
    expect(partners(fresh, true).size).toBeGreaterThan(1);
    expect(partners(plain, false).size).toBeGreaterThan(1);
  });

  it('prefers syllables sharing the consonant or the vowel', () => {
    const v = view(...learned('syl:ma', 'syl:mo', 'syl:la', 'syl:lo', 'syl:le', 'syl:lu'));
    for (const seed of SEEDS) {
      expect(['syl:mo', 'syl:la']).toContain(pick(request('syl:ma'), v, seed)?.[1]);
    }
  });

  it('is deterministic for a seed', () => {
    const v = view(...letters);
    expect(pick(request('letter:a', { count: 4 }), v, 9)).toEqual(
      pick(request('letter:a', { count: 4 }), v, 9),
    );
  });
});

describe('placeCorrect (G13)', () => {
  it('never uses the blocked position and keeps every option', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { list, correctIndex } = placeCorrect('T', ['a', 'b'], 1, createRng(seed));
      expect(correctIndex).not.toBe(1);
      expect(list[correctIndex]).toBe('T');
      expect(list.slice().sort()).toEqual(['T', 'a', 'b']);
    }
  });

  it('uses every position when none is blocked', () => {
    const seen = new Set(
      SEEDS.map((seed) => placeCorrect('T', ['a', 'b'], null, createRng(seed)).correctIndex),
    );
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it('puts a 2-option target at either position unless one is blocked', () => {
    const free = SEEDS.map((seed) => placeCorrect('T', ['a'], null, createRng(seed)).correctIndex);
    expect([...new Set(free)].sort()).toEqual([0, 1]);
    for (const seed of SEEDS) {
      expect(placeCorrect('T', ['a'], 0, createRng(seed))).toEqual({
        list: ['a', 'T'],
        correctIndex: 1,
      });
    }
  });
});

describe('chooseExtraTile (G29)', () => {
  const mama = (box: ItemProgress['box']) => item('word:mama', { box });
  const mFamily = M_FAMILY.map((id) => masteredItem(id));

  it('gives no extra tile below word box 2', () => {
    expect(chooseExtraTile('word:mama', view(...mFamily, mama(1)), createRng(1))).toBeNull();
  });

  it('picks an introduced open syllable that is not a part, preferring the same start', () => {
    const v = view(...mFamily, masteredItem('syl:la'), mama(2));
    for (const seed of SEEDS) {
      const tile = chooseExtraTile('word:mama', v, createRng(seed));
      expect(['syl:mo', 'syl:mu', 'syl:mi', 'syl:me', 'syl:my']).toContain(tile);
    }
  });

  it('never picks a new-today, closed or excluded syllable', () => {
    const v = viewOf(
      progressOf(
        masteredItem('syl:ma'),
        masteredItem('syl:mo'),
        masteredItem('syl:mu'),
        masteredItem('syl:lot'),
        masteredItem('syl:la'),
        mama(2),
      ),
      { newToday: new Set<ItemId>(['syl:mo']) },
    );
    const exclude = new Set<ItemId>(['syl:mu']);
    for (const seed of SEEDS) {
      expect(chooseExtraTile('word:mama', v, createRng(seed), exclude)).toBe('syl:la');
    }
  });
});

describe('chooseE7Distractors (G13)', () => {
  const READING: readonly ItemProgress[] = [
    ...VOWEL_IDS.map((id) => masteredItem(id)),
    masteredItem('letter:m'),
    ...M_FAMILY.map((id) => masteredItem(id)),
    ...(['letter:l', 'syl:la', 'syl:le', 'letter:t', 'syl:ta', 'syl:ty'] as const).map((id) =>
      masteredItem(id),
    ),
    masteredItem('word:mata'),
    masteredItem('word:lama'),
  ];
  const withLot = [...READING, masteredItem('syl:lo'), masteredItem('syl:lot')];

  it('ranks the same first syllable, then the same first grapheme', () => {
    for (const seed of SEEDS) {
      expect(chooseE7Distractors('word:mata', view(...READING), createRng(seed))).toEqual([
        'word:mamuty',
        'word:motyle',
      ]);
    }
  });

  it('keeps pictures and stems distinct (no LAMA with LAMY)', () => {
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors('word:lama', view(...withLot), createRng(seed)) ?? [];
      expect(picked).toHaveLength(2);
      expect(picked).toContain('word:lot');
      expect(picked).not.toContain('word:lamy');
      const defs = ['word:lama' as const, ...picked].map((id) => INDEX.words.get(id));
      expect(new Set(defs.map((w) => w?.image)).size).toBe(3);
      expect(new Set(defs.map((w) => w?.stem)).size).toBe(3);
    }
  });

  it('never shows a word with the picture of the target', () => {
    const words = CONTENT.words.map((w) =>
      w.id === 'word:mamuty' ? { ...w, image: 'IMG_MATA' } : w,
    );
    const index = indexContent({ ...CONTENT, words });
    for (const seed of SEEDS) {
      const v = viewOf(progressOf(...READING), { index });
      const picked = chooseE7Distractors('word:mata', v, createRng(seed));
      expect(picked?.[0]).toBe('word:motyle');
      expect(picked).not.toContain('word:mamuty');
    }
  });

  it('skips E7 when no available word matches, though one of the curriculum does (LOT)', () => {
    expect(chooseE7Distractors('word:lama', view(...READING), createRng(1))).toBeNull();
  });

  it('takes non-matching pictures when no word of the curriculum matches (EMU)', () => {
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors('word:emu', view(...READING), createRng(seed)) ?? [];
      expect(picked).toHaveLength(2);
      for (const id of picked) expect(INDEX.words.get(id)?.text.startsWith('E')).toBe(false);
    }
  });

  it('never puts two words of a picture conflict in one task (G14)', () => {
    const conflicts = [
      ['word:mata', 'word:mamuty'],
      ['word:motyle', 'word:lama'],
    ] as const;
    const index = indexContent({ ...CONTENT, pictureConflicts: conflicts });
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors(
        'word:mata',
        viewOf(progressOf(...READING), { index }),
        createRng(seed),
      );
      expect(picked?.[0]).toBe('word:motyle');
      expect(picked).not.toContain('word:mamuty');
      expect(picked).not.toContain('word:lama');
    }
  });

  it('returns options.e7 - 1 distractors', () => {
    const params: EngineParams = { ...PARAMS, options: { ...PARAMS.options, e7: 4 } };
    const picked = chooseE7Distractors(
      'word:mata',
      viewOf(progressOf(...READING), { params }),
      createRng(1),
    );
    expect(picked).toHaveLength(3);
    expect(picked?.slice(0, 2)).toEqual(['word:mamuty', 'word:motyle']);
  });

  it('skips E7 when only same-stem candidates are left', () => {
    const few = [
      ...VOWEL_IDS.map((id) => masteredItem(id)),
      masteredItem('letter:m'),
      masteredItem('letter:l'),
      masteredItem('syl:la'),
      masteredItem('syl:ma'),
      masteredItem('syl:my'),
    ];
    expect(chooseE7Distractors('word:lama', view(...few), createRng(1))).toBeNull();
  });

  it('uses at most one word introduced today among the three pictures', () => {
    const newToday = new Set<ItemId>(['word:lot', 'word:mata']);
    const v = viewOf(progressOf(...withLot, item('word:lot')), { newToday });
    for (const seed of SEEDS) {
      const picked = chooseE7Distractors('word:lama', v, createRng(seed)) ?? [];
      expect(picked.filter((id) => newToday.has(id)).length).toBeLessThanOrEqual(1);
    }
  });

  it('skips excluded words and words that are not e7Eligible', () => {
    const exclude = new Set<ItemId>(['word:mamuty']);
    const picked = chooseE7Distractors('word:mata', view(...READING), createRng(3), exclude);
    expect(picked?.[0]).toBe('word:motyle');
    expect(picked).not.toContain('word:mamuty');
    expect(chooseE7Distractors('word:mama', view(...READING), createRng(1))).toBeNull();
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/distractors.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/distractors.test.ts` with `Error: Cannot find module '../../src/engine/distractors' imported from …/tests/engine/distractors.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/distractors.ts`:

```ts
import { isLetterId, isPhonemeId, isSyllableId, itemText } from './ids';
import { itemState } from './leitner';
import { availableWords } from './program';
import { itemAudioKey } from './prompts';
import { shuffle } from './rng';
import type {
  ItemId,
  OptionRequest,
  PlanningView,
  Rng,
  SyllableDef,
  WordDef,
  WordId,
} from './types';

const NO_ITEMS: ReadonlySet<ItemId> = new Set<ItemId>();

/** G12: C/G (content visualPairs) and syllables differing only by C/G look alike. */
function lookAlike(view: PlanningView, a: ItemId, b: ItemId): boolean {
  if (isLetterId(a) && isLetterId(b)) {
    return view.index.content.visualPairs.some(
      ([x, y]) => (x === a && y === b) || (x === b && y === a),
    );
  }
  if (isSyllableId(a) && isSyllableId(b)) {
    const ta = itemText(view.index, a);
    const tb = itemText(view.index, b);
    if (ta === null || tb === null || ta === tb) return false;
    return ta.replaceAll('C', 'G') === tb.replaceAll('C', 'G');
  }
  return false;
}

/** Look-alike items never appear together until both are mastered (G12). */
function visualConflict(view: PlanningView, a: ItemId, b: ItemId): boolean {
  if (!lookAlike(view, a, b)) return false;
  const mastered = (id: ItemId) => itemState(view.progress[id], view.params) === 'mastered';
  return !(mastered(a) && mastered(b));
}

/** First grapheme of a word part: the glyph of a letter, the first grapheme of a syllable. */
function firstGrapheme(view: PlanningView, part: ItemId): string | undefined {
  if (isLetterId(part)) return view.index.letters.get(part)?.glyph;
  if (isSyllableId(part)) return view.index.syllables.get(part)?.graphemes[0];
  return undefined;
}

/** Syllables sharing the consonant or the vowel (the blend parts) are harder to tell apart. */
function sharesPart(a: SyllableDef, b: SyllableDef): boolean {
  return a.blend[0] === b.blend[0] || a.blend[1] === b.blend[1];
}

/**
 * Options for E0 / E2 / E3 / E5 and the E4 question, the target first; null when no valid
 * distractor exists (then the exercise is not planned, G8). Pool: introduced items of the
 * target's kind (E0: every recorded phoneme). Never the same text, never look-alikes unless both
 * are mastered (G12), at most one item introduced today among all options counting the target
 * (§4; E0 exempt: its options are sounds). Ranking: confused partners when preferConfused
 * (§5.3), then syllables sharing a part, then random.
 */
export function chooseDistractors(
  req: OptionRequest,
  view: PlanningView,
  rng: Rng,
): ItemId[] | null {
  const { index } = view;
  const target = req.target;
  let pool: ItemId[];
  if (isPhonemeId(target)) {
    pool = index.content.phonemes
      .map((p) => p.id)
      .filter((id) => view.audio.isRecorded(itemAudioKey(id, index)));
  } else if (isLetterId(target)) {
    pool = index.content.letters.map((l) => l.id).filter((id) => view.progress[id] !== undefined);
  } else if (isSyllableId(target)) {
    pool = index.content.syllables.map((s) => s.id).filter((id) => view.progress[id] !== undefined);
  } else {
    return null;
  }
  const exempt = isPhonemeId(target);
  const noNew = !exempt && (req.noNewOptions || view.newToday.has(target));
  const targetText = itemText(index, target);
  pool = pool.filter(
    (id) =>
      id !== target &&
      !req.exclude.has(id) &&
      !(noNew && view.newToday.has(id)) &&
      (exempt || itemText(index, id) !== targetText) &&
      !visualConflict(view, target, id),
  );
  const confused = req.preferConfused && !noNew ? view.confusions.get(target) : undefined;
  const targetSyllable = isSyllableId(target) ? index.syllables.get(target) : undefined;
  const score = (id: ItemId): number => {
    let s = rng.next();
    const count = confused?.get(id);
    if (count !== undefined) s += 10 + count;
    const other = isSyllableId(id) ? index.syllables.get(id) : undefined;
    if (targetSyllable !== undefined && other !== undefined && sharesPart(targetSyllable, other)) {
      s += 1;
    }
    return s;
  };
  const ranked = pool.map((id) => ({ id, s: score(id) })).sort((x, y) => y.s - x.s);
  const out: ItemId[] = [target];
  let newUsed = noNew;
  for (const { id } of ranked) {
    if (out.length >= req.count) break;
    if (!exempt && view.newToday.has(id)) {
      if (newUsed) continue;
      newUsed = true;
    }
    out.push(id);
  }
  return out.length >= 2 ? out : null;
}

/**
 * G13: the target at a random position other than `blockedIndex` (the position of the last
 * session.maxSamePositionInRow correct answers, see blockedCorrectIndex), the other options
 * shuffled around it.
 */
export function placeCorrect<T>(
  target: T,
  others: readonly T[],
  blockedIndex: number | null,
  rng: Rng,
): { list: T[]; correctIndex: number } {
  const size = others.length + 1;
  const positions = Array.from({ length: size }, (_, i) => i).filter((i) => i !== blockedIndex);
  const correctIndex = positions[rng.int(positions.length)] ?? 0;
  const list = shuffle(others, rng);
  list.splice(correctIndex, 0, target);
  return { list, correctIndex };
}

/**
 * G29: the extra (wrong) E6 tile from word box e6ExtraTileFromBox on: an introduced open syllable
 * that is not new today, not one of the word's parts and not excluded; syllables starting like
 * one of the parts are preferred.
 */
export function chooseExtraTile(
  word: WordId,
  view: PlanningView,
  rng: Rng,
  exclude: ReadonlySet<ItemId> = NO_ITEMS,
): ItemId | null {
  const progress = view.progress[word];
  const def = view.index.words.get(word);
  if (progress === undefined || def === undefined) return null;
  if (progress.box < view.params.words.e6ExtraTileFromBox) return null;
  const partTexts = new Set(def.parts.map((p) => itemText(view.index, p)));
  const partStarts = new Set(def.parts.map((p) => firstGrapheme(view, p)));
  const pool = view.index.content.syllables.filter(
    (s) =>
      s.kind === 'open' &&
      view.progress[s.id] !== undefined &&
      !view.newToday.has(s.id) &&
      !exclude.has(s.id) &&
      !partTexts.has(s.text),
  );
  const similar = pool.filter((s) => partStarts.has(s.graphemes[0]));
  const list = similar.length > 0 ? similar : pool;
  if (list.length === 0) return null;
  return list[rng.int(list.length)]?.id ?? null;
}

/** G14: two words whose pictures could both answer either of them (content pictureConflicts). */
function pictureConflict(view: PlanningView, a: WordId, b: WordId): boolean {
  return view.index.content.pictureConflicts.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}

/**
 * G13: the E7 picture distractors (options.e7 - 1 of them), or null when the word must skip E7
 * today. Candidates: available e7Eligible words with another picture and another stem than the
 * target and each other, no picture conflict (G14), not excluded, at most one of all options
 * introduced today (§4). Ranked by same first part (+2) and same first grapheme (+1). At least
 * words.e7MinMatchingDistractors of them must match, but only when another e7Eligible word of the
 * curriculum matches the target; a target that no word matches (DOM, JAJO, HIPOPOTAM, ...) takes
 * the best non-matching ones (G13: "gdzie to możliwe").
 */
export function chooseE7Distractors(
  word: WordId,
  view: PlanningView,
  rng: Rng,
  exclude: ReadonlySet<ItemId> = NO_ITEMS,
): WordId[] | null {
  const target = view.index.words.get(word);
  if (target?.e7Eligible !== true) return null;
  const count = view.params.options.e7 - 1;
  const targetNew = view.newToday.has(word) || view.progress[word] === undefined;
  const apart = (a: WordDef, b: WordDef): boolean =>
    a.id !== b.id && a.image !== b.image && a.stem !== b.stem && !pictureConflict(view, a.id, b.id);
  const matchScore = (w: WordDef): number =>
    (w.parts[0] === target.parts[0] ? 2 : 0) + (w.graphemes[0] === target.graphemes[0] ? 1 : 0);
  const candidates = availableWords(view.index, view.progress, view.today, view.params)
    .map((id) => view.index.words.get(id))
    .filter(
      (w): w is WordDef =>
        w !== undefined && w.e7Eligible && !exclude.has(w.id) && apart(target, w),
    );
  const ranked = shuffle(candidates, rng).sort((a, b) => matchScore(b) - matchScore(a));
  const picked: WordDef[] = [];
  let newUsed = targetNew;
  for (const w of ranked) {
    if (picked.length === count) break;
    if (picked.some((p) => !apart(p, w))) continue;
    if (view.newToday.has(w.id)) {
      if (newUsed) continue;
      newUsed = true;
    }
    picked.push(w);
  }
  if (picked.length < count) return null;
  const canMatch = view.index.content.words.some(
    (w) => w.role === 'reading' && w.e7Eligible && apart(target, w) && matchScore(w) > 0,
  );
  const required = canMatch ? view.params.words.e7MinMatchingDistractors : 0;
  if (picked.filter((w) => matchScore(w) > 0).length < required) return null;
  return picked.map((w) => w.id);
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/distractors.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  34 passed (34)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/distractors.ts tests/engine/distractors.test.ts
git commit -m "feat(engine): add distractor selection"
```


### Task 18: Task builder

**Files:**
- Create: `src/engine/taskBuilder.ts`
- Test: `tests/engine/taskBuilder.test.ts`

One task from a build request, or `null` when it cannot be played as specified: wrong target
kind, no valid distractor, no cue word with audio, a review E4 without a question, an E6 word with
one part, no E7 distractors, or any required audio missing (G9: such a task is never planned).
Every choice task, the E4 question included, takes its option count from the request (2 for
warm-up, easy and ending tasks) or else from the item: new 2, learning 3, high 4. `placeCorrect`
never puts the correct answer at `BuildRequest.blockedCorrectIndex` (G13, decision 33). The test
also builds a task for every MVP reading word and E7 for every `e7Eligible` one (G4).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/taskBuilder.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { exercisesFor } from '../../src/engine/eligibility';
import { createRng } from '../../src/engine/rng';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  AudioKey,
  BuildRequest,
  ExerciseId,
  ItemId,
  PlanningView,
  Task,
} from '../../src/engine/types';
import {
  CONTENT,
  INDEX,
  L_FAMILY,
  M_FAMILY,
  VOWEL_IDS,
  audioWithout,
  deepFreeze,
  item,
  masteredItem,
  progressOf,
  viewOf,
} from './fixtures';

function req(
  target: ItemId,
  exercise: ExerciseId,
  overrides: Partial<BuildRequest> = {},
): BuildRequest {
  return {
    item: target,
    exercise,
    source: 'review',
    index: 4,
    sessionId: 's1',
    scheduled: true,
    isNew: false,
    introduces: null,
    step: null,
    optionCount: null,
    blockedCorrectIndex: null,
    exclude: new Set(),
    ...overrides,
  };
}

const build = (r: BuildRequest, view: PlanningView, seed = 1): Task | null =>
  buildTask(r, view, createRng(seed));

/** Vowels, M, L, T and their syllables learned long ago (box 2); every reading word is available. */
const LEARNED: readonly ItemId[] = [
  ...VOWEL_IDS,
  'letter:m',
  'letter:l',
  'letter:t',
  ...M_FAMILY,
  ...L_FAMILY,
  'syl:ta',
  'syl:to',
  'syl:ty',
];
const learnedView = (overrides: Partial<PlanningView> = {}): PlanningView =>
  viewOf(deepFreeze(progressOf(...LEARNED.map((id) => item(id, { box: 2 })))), overrides);

function choice(task: Task | null): { items: ItemId[]; correct: ItemId | undefined } {
  if (task === null || !('options' in task)) throw new Error('not a choice task');
  return {
    items: task.options.map((o) => o.item),
    correct: task.options[task.correctIndex]?.item,
  };
}

describe('buildTask: common fields', () => {
  it('fills the task base from the request', () => {
    const task = build(
      req('letter:m', 'E2_FIND_LETTER', { source: 'consolidate', step: 'step:m', index: 7 }),
      learnedView(),
    );
    expect(task).toMatchObject({
      id: 's1#7',
      index: 7,
      exercise: 'E2_FIND_LETTER',
      target: 'letter:m',
      graded: true,
      isNew: false,
      introduces: null,
      step: 'step:m',
      scheduled: true,
      source: 'consolidate',
    });
  });

  it('returns null for an unknown item or an item of the wrong kind', () => {
    expect(build(req('letter:q', 'E2_FIND_LETTER'), learnedView())).toBeNull();
    expect(build(req('syl:ma', 'E2_FIND_LETTER'), learnedView())).toBeNull();
    expect(build(req('letter:m', 'E5_FIND_SYLLABLE'), learnedView())).toBeNull();
    expect(build(req('letter:m', 'E4_BLEND'), learnedView())).toBeNull();
  });
});

describe('buildTask: E1', () => {
  it('introduces a letter with its cue word: 3 touches, ungraded, the glyph on screen', () => {
    const task = build(
      req('letter:m', 'E1_INTRO_LETTER', { source: 'new', isNew: true, introduces: 'letter:m' }),
      viewOf({}),
    );
    expect(task).toMatchObject({
      exercise: 'E1_INTRO_LETTER',
      graded: false,
      letter: 'letter:m',
      glyph: 'M',
      cueWord: 'word:mis',
      image: 'IMG_MIS',
      touches: 3,
      prompt: ['phr:to_jest_literka', 'ph:m', 'phr:jak', 'word:mis'],
      display: ['M'],
    });
  });

  it('leaves out "jak" and the cue word when the cue has no audio, and for Y', () => {
    const noCue = build(
      req('letter:m', 'E1_INTRO_LETTER', { isNew: true, introduces: 'letter:m' }),
      viewOf({}, { audio: audioWithout('word:mis') }),
    );
    expect(noCue).toMatchObject({
      cueWord: null,
      image: null,
      prompt: ['phr:to_jest_literka', 'ph:m'],
    });
    const y = build(req('letter:y', 'E1_INTRO_LETTER', { introduces: 'letter:y' }), viewOf({}));
    expect(y).toMatchObject({ cueWord: null, prompt: ['phr:to_jest_literka', 'ph:y'] });
  });

  it('ignores a cue word that does not start with the letter sound', () => {
    const letters = CONTENT.letters.map((l) =>
      l.id === 'letter:m' ? { ...l, cueWord: 'word:lis' as const } : l,
    );
    const index = indexContent({ ...CONTENT, letters });
    const task = build(
      req('letter:m', 'E1_INTRO_LETTER', { introduces: 'letter:m' }),
      viewOf({}, { index }),
    );
    expect(task).toMatchObject({ cueWord: null, prompt: ['phr:to_jest_literka', 'ph:m'] });
  });

  it('is not built without the parent recording of the phoneme (G9)', () => {
    const view = viewOf({}, { audio: audioWithout('ph:m') });
    expect(build(req('letter:m', 'E1_INTRO_LETTER'), view)).toBeNull();
  });
});

describe('buildTask: E2, E3, E5', () => {
  it('E2 asks "Gdzie jest" + the phoneme and shows the option glyphs', () => {
    const task = build(req('letter:m', 'E2_FIND_LETTER'), learnedView());
    if (task?.exercise !== 'E2_FIND_LETTER') throw new Error('no E2');
    expect(task.prompt).toEqual(['phr:gdzie_jest', 'ph:m']);
    expect(task.options).toHaveLength(3); // learning item (box 2): 3 options
    expect(choice(task).correct).toBe('letter:m');
    expect(task.display).toEqual(task.options.map((o) => o.text));
    expect(task.requiredAudio).toEqual([
      { key: 'phr:gdzie_jest', recordedOnly: false },
      { key: 'ph:m', recordedOnly: true },
    ]);
  });

  it('E3 names a cue word with a picture and asks for its first letter', () => {
    const task = build(req('letter:l', 'E3_FIRST_LETTER'), learnedView());
    if (task?.exercise !== 'E3_FIRST_LETTER') throw new Error('no E3');
    expect(['word:lama', 'word:lamy', 'word:lot', 'word:lis', 'word:lew']).toContain(task.cueWord);
    const thisIs = task.cueWord === 'word:lamy' ? 'phr:to_sa' : 'phr:to_jest';
    expect(task.prompt).toEqual([thisIs, task.cueWord, 'phr:na_jaka_literke_zaczyna_sie_to_slowo']);
    expect(task.image).toBe(INDEX.words.get(task.cueWord)?.image);
    expect(choice(task).correct).toBe('letter:l');
    expect(task.requiredAudio).toContainEqual({ key: 'ph:l', recordedOnly: true });
  });

  it('E3 is not built when no cue word of the letter has audio', () => {
    const view = learnedView({
      audio: audioWithout('word:lama', 'word:lamy', 'word:lot', 'word:lis', 'word:lew'),
    });
    expect(build(req('letter:l', 'E3_FIRST_LETTER'), view)).toBeNull();
  });

  it('E5 asks for a syllable among syllables', () => {
    const task = build(req('syl:mo', 'E5_FIND_SYLLABLE'), learnedView());
    if (task?.exercise !== 'E5_FIND_SYLLABLE') throw new Error('no E5');
    expect(task.prompt).toEqual(['phr:gdzie_jest', 'syl:mo']);
    expect(choice(task).items.every((id) => id.startsWith('syl:'))).toBe(true);
    expect(choice(task).correct).toBe('syl:mo');
  });

  it('uses 2 options for a new item and the override for easy tasks', () => {
    const view = learnedView();
    const fresh = build(req('letter:m', 'E2_FIND_LETTER', { isNew: true }), view);
    expect(choice(fresh).items).toHaveLength(2);
    const easy = build(
      req('letter:m', 'E2_FIND_LETTER', { source: 'ending', optionCount: 2 }),
      view,
    );
    expect(choice(easy).items).toHaveLength(2);
  });

  it('uses 4 options for a high-box item', () => {
    const view = learnedView({
      progress: progressOf(...LEARNED.map((id) => item(id, { box: id === 'letter:m' ? 4 : 2 }))),
    });
    expect(choice(build(req('letter:m', 'E2_FIND_LETTER'), view)).items).toHaveLength(4);
  });

  it('is not built without a valid distractor', () => {
    const view = viewOf(progressOf(item('letter:a')));
    expect(build(req('letter:a', 'E2_FIND_LETTER'), view)).toBeNull();
  });

  it('never puts the correct answer at the blocked position (G13)', () => {
    const view = learnedView();
    for (let seed = 1; seed <= 200; seed++) {
      for (const blocked of [0, 1, 2]) {
        const task = build(
          req('letter:m', 'E2_FIND_LETTER', { blockedCorrectIndex: blocked }),
          view,
          seed,
        );
        if (task === null || !('correctIndex' in task)) throw new Error('no task');
        expect(task.correctIndex).not.toBe(blocked);
      }
    }
  });
});

describe('buildTask: E4', () => {
  it('slides a continuant: phoneme, phoneme, syllable (G10), then asks the question', () => {
    const task = build(req('syl:ma', 'E4_BLEND'), learnedView());
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.parts.map((p) => p.text)).toEqual(['M', 'A']);
    expect(task.demo).toEqual(['ph:m', 'ph:a', 'syl:ma']);
    expect(task.prompt).toEqual(['phr:polacz_literki']);
    expect(task.question?.prompt).toEqual(['phr:gdzie_jest', 'syl:ma']);
    expect(task.question?.options).toHaveLength(3);
    expect(task.graded).toBe(true);
    expect(task.requiredAudio).toContainEqual({ key: 'syl:ma', recordedOnly: true }); // M4
  });

  it('counts the E4 question options like every choice task (high 4, the override)', () => {
    const high = learnedView({
      progress: progressOf(...LEARNED.map((id) => item(id, { box: id === 'syl:ma' ? 4 : 2 }))),
    });
    const highTask = build(req('syl:ma', 'E4_BLEND'), high);
    if (highTask?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(highTask.question?.options).toHaveLength(4);
    const easy = build(
      req('syl:ma', 'E4_BLEND', { source: 'ending', optionCount: 2 }),
      learnedView(),
    );
    if (easy?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(easy.question?.options).toHaveLength(2);
  });

  it('slides a stop with the syllable only (G10)', () => {
    const task = build(req('syl:ta', 'E4_BLEND'), learnedView());
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.demo).toEqual(['syl:ta']);
  });

  it('introduces a closed syllable from its open syllable and final letter (M5)', () => {
    const progress = progressOf(
      ...LEARNED.map((id) => item(id, { box: 2 })),
      item('syl:tam', { introducedAt: '2027-01-11' }),
    );
    const task = build(
      req('syl:lot', 'E4_BLEND', { source: 'new', isNew: true, introduces: 'syl:lot' }),
      viewOf(progress, { newToday: new Set<ItemId>(['syl:tam']) }),
    );
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.parts.map((p) => p.text)).toEqual(['LO', 'T']);
    expect(task.demo).toEqual(['syl:lo', 'syl:lot']);
    expect(task.question?.options.map((o) => o.item)).not.toContain('syl:tam');
  });

  it('is a demo only, ungraded, when an intro has no valid distractor', () => {
    const task = build(
      req('syl:ma', 'E4_BLEND', { source: 'new', isNew: true, introduces: 'syl:ma' }),
      viewOf(progressOf(...VOWEL_IDS.map((id) => item(id)), item('letter:m'))),
    );
    if (task?.exercise !== 'E4_BLEND') throw new Error('no E4');
    expect(task.question).toBeNull();
    expect(task.graded).toBe(false);
    expect(task.display).toEqual(['M', 'A', 'MA']);
  });

  it('is not built for a review without a question', () => {
    const view = viewOf(progressOf(...VOWEL_IDS.map((id) => item(id)), item('syl:ma')));
    expect(build(req('syl:ma', 'E4_BLEND'), view)).toBeNull();
  });

  it('is not built without the recorded syllable (M4)', () => {
    const view = learnedView({
      audio: { has: () => true, isRecorded: (key: AudioKey) => key !== 'syl:ma' },
    });
    expect(build(req('syl:ma', 'E4_BLEND'), view)).toBeNull();
  });
});

describe('buildTask: E6', () => {
  it('gives MAMA two separate MA tiles and a solution that rebuilds the word', () => {
    const task = build(req('word:mama', 'E6_BUILD_WORD'), learnedView());
    if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
    expect(task.tiles.map((t) => t.text)).toEqual(['MA', 'MA']);
    expect(task.solution.map((i) => task.tiles[i]?.text).join('')).toBe('MAMA');
    expect(task.prompt).toEqual(['phr:to_jest', 'word:mama', 'phr:uloz_to_slowo']);
    expect(task.image).toBe('IMG_MAMA');
  });

  it('adds one extra tile from word box 2 (G29) and says "To są" for a plural', () => {
    const progress = progressOf(
      ...LEARNED.map((id) => item(id, { box: 2 })),
      item('word:motyle', { box: 2 }),
    );
    for (let seed = 1; seed <= 30; seed++) {
      const task = build(req('word:motyle', 'E6_BUILD_WORD'), viewOf(progress), seed);
      if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
      expect(task.tiles).toHaveLength(4);
      expect(task.solution.map((i) => task.tiles[i]?.text).join('')).toBe('MOTYLE');
      expect(task.prompt[0]).toBe('phr:to_sa');
      expect(task.tiles.every((t) => t.audio !== null)).toBe(true);
    }
  });

  it('uses the vowel letter as the tile of a one-letter part (G11: E-MU)', () => {
    const task = build(req('word:emu', 'E6_BUILD_WORD'), learnedView());
    if (task?.exercise !== 'E6_BUILD_WORD') throw new Error('no E6');
    expect(task.tiles.map((t) => t.item).sort()).toEqual(['letter:e', 'syl:mu']);
    expect(task.requiredAudio).toContainEqual({ key: 'ph:e', recordedOnly: true });
  });

  it('is not built for a one-part word or when a tile has no audio', () => {
    expect(build(req('word:lot', 'E6_BUILD_WORD'), learnedView())).toBeNull();
    const view = learnedView({ audio: audioWithout('syl:ma') });
    expect(build(req('word:mama', 'E6_BUILD_WORD'), view)).toBeNull();
  });
});

describe('buildTask: E7', () => {
  it('shows only the word, plays no word audio before the answer, offers 3 pictures', () => {
    const task = build(req('word:mata', 'E7_READ_MATCH'), learnedView());
    if (task?.exercise !== 'E7_READ_MATCH') throw new Error('no E7');
    expect(task.display).toEqual(['MATA']);
    expect(task.text).toBe('MATA');
    expect(task.prompt).toEqual(['phr:przeczytaj_i_pokaz_obrazek']);
    expect(task.prompt.some((k) => k.startsWith('word:'))).toBe(false);
    expect(task.options).toHaveLength(3);
    expect(task.options.every((o) => o.text === null && o.image !== null)).toBe(true);
    expect(choice(task).correct).toBe('word:mata');
    expect(task.hint).toEqual(['syl:ma', 'syl:ta']);
    expect(task.reward).toEqual(['word:mata']);
  });

  it('is not built when no G13 distractors exist', () => {
    const view = viewOf(progressOf(...VOWEL_IDS.map((id) => item(id)), item('syl:mu')));
    expect(build(req('word:emu', 'E7_READ_MATCH'), view)).toBeNull();
  });
});

describe('buildTask: the MVP curriculum', () => {
  it('builds a task for every reading word, E7 for every e7Eligible one (DOM has only E7)', () => {
    const index = indexContent(curriculum);
    const ids: ItemId[] = [
      ...curriculum.letters.map((l) => l.id),
      ...curriculum.syllables.map((s) => s.id),
      ...curriculum.words.filter((w) => w.role === 'reading').map((w) => w.id),
    ];
    const view = viewOf(progressOf(...ids.map((id) => masteredItem(id))), { index });
    const violations = curriculum.words
      .filter((w) => w.role === 'reading')
      .flatMap((w) => {
        const built = exercisesFor(w.id, view, 'review').filter(
          (exercise) => build(req(w.id, exercise), view) !== null,
        );
        if (built.length === 0) return [`${w.text}: no exercise`];
        return w.e7Eligible && !built.includes('E7_READ_MATCH') ? [`${w.text}: no E7`] : [];
      });
    expect(violations).toEqual([]);
  });
});

describe('buildTask: E0', () => {
  it('plays a cue word and offers recorded phoneme sounds, no text', () => {
    const task = build(req('phon:k', 'E0_FIRST_SOUND_PIC', { source: 'e0' }), viewOf({}));
    if (task?.exercise !== 'E0_FIRST_SOUND_PIC') throw new Error('no E0');
    expect(['word:kot', 'word:kura']).toContain(task.cueWord);
    expect(task.prompt).toEqual([
      'phr:posluchaj',
      task.cueWord,
      'phr:na_jaka_gloske_zaczyna_sie_to_slowo',
    ]);
    expect(task.display).toEqual([]);
    expect(task.options).toHaveLength(2);
    expect(task.options.every((o) => o.text === null && o.audio?.startsWith('ph:'))).toBe(true);
  });

  it('offers 3 sounds from box 2 on', () => {
    const view = viewOf(progressOf(item('phon:k', { box: 2 })));
    const task = build(req('phon:k', 'E0_FIRST_SOUND_PIC'), view);
    expect(choice(task).items).toHaveLength(3);
  });

  it('is not built without a recorded distractor sound', () => {
    const view = viewOf({}, { audio: audioWithout('ph:l', 'ph:m') });
    expect(build(req('phon:k', 'E0_FIRST_SOUND_PIC'), view)).toBeNull();
  });
});

describe('buildTask: audio (G9)', () => {
  it.each([
    ['letter:m', 'E2_FIND_LETTER', 'phr:gdzie_jest'],
    ['letter:m', 'E2_FIND_LETTER', 'ph:m'],
    ['syl:mo', 'E5_FIND_SYLLABLE', 'syl:mo'],
    ['word:mata', 'E7_READ_MATCH', 'phr:przeczytaj_i_pokaz_obrazek'],
    ['word:mata', 'E7_READ_MATCH', 'word:mata'],
  ] as const)('does not build %s %s without %s', (target, exercise, key) => {
    expect(build(req(target, exercise), learnedView({ audio: audioWithout(key) }))).toBeNull();
  });
});

describe('buildTask: determinism', () => {
  it('builds the same task from the same seed', () => {
    const r = req('letter:m', 'E3_FIRST_LETTER');
    expect(build(r, learnedView(), 9)).toEqual(build(r, learnedView(), 9));
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/taskBuilder.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/taskBuilder.test.ts` with `Error: Cannot find module '../../src/engine/taskBuilder' imported from …/tests/engine/taskBuilder.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/taskBuilder.ts`:

```ts
import {
  chooseDistractors,
  chooseE7Distractors,
  chooseExtraTile,
  placeCorrect,
} from './distractors';
import { isLetterId, isPhonemeId, isSyllableId, isWordId, itemExists, itemText } from './ids';
import {
  E4_PROMPT,
  E7_PROMPT,
  canPlay,
  e0Prompt,
  e1Prompt,
  e3Prompt,
  e4Demo,
  e6Prompt,
  findPrompt,
  itemAudioKey,
  requiredAudio,
} from './prompts';
import { pickOne, shuffle } from './rng';
import type {
  AudioKey,
  BuildRequest,
  E4Question,
  ItemId,
  PlanningView,
  Rng,
  Task,
  TaskBase,
  TaskOption,
  TaskSource,
  WordDef,
} from './types';

const EASY_SOURCES: ReadonlySet<TaskSource> = new Set(['warmup', 'easy', 'ending']);

/** A tile with the item's text (letters, syllables); sound only where the option must play it. */
function textOption(view: PlanningView, id: ItemId, audio: AudioKey | null = null): TaskOption {
  return { item: id, text: itemText(view.index, id), image: null, audio };
}

/** Options including the target: new 2, learning 3, high (box >= mastery.minBox) 4, or the override. */
function optionCount(req: BuildRequest, view: PlanningView): number {
  if (req.optionCount !== null) return req.optionCount;
  if (req.isNew) return view.params.options.newItem;
  const box = view.progress[req.item]?.box ?? 0;
  return box >= view.params.mastery.minBox
    ? view.params.options.high
    : view.params.options.learning;
}

/** E3 / E0 cue: a word with a picture whose audio is available. */
function playableCue(ids: readonly ItemId[], view: PlanningView, rng: Rng): WordDef | undefined {
  const cues = ids
    .filter(isWordId)
    .filter((id) => view.audio.has(id))
    .map((id) => view.index.words.get(id))
    .filter((w): w is WordDef => w !== undefined);
  return pickOne(cues, rng);
}

/**
 * Builds one task, or returns null when it cannot be played as specified: unknown target or a
 * target of the wrong kind, no valid distractor (E0/E2/E3/E5), no cue word with audio (E0/E3), a
 * review E4 without a question, an E6 word with fewer than 2 parts, no G13 distractors (E7), or
 * any required audio missing (G9: such a task is never planned).
 */
export function buildTask(req: BuildRequest, view: PlanningView, rng: Rng): Task | null {
  const { index, params } = view;
  const item = req.item;
  if (!itemExists(index, item)) return null;
  const easy = EASY_SOURCES.has(req.source);
  const base: Omit<TaskBase, 'exercise'> = {
    id: `${req.sessionId}#${req.index}`,
    index: req.index,
    target: item,
    graded: true,
    isNew: req.isNew,
    introduces: req.introduces,
    step: req.step,
    scheduled: req.scheduled,
    source: req.source,
    prompt: [],
    requiredAudio: [],
    display: [],
  };
  const choose = (noNewOptions: boolean, count: number, preferConfused: boolean) =>
    chooseDistractors(
      { target: item, noNewOptions, count, preferConfused, exclude: req.exclude },
      view,
      rng,
    );

  let task: Task;
  switch (req.exercise) {
    case 'E1_INTRO_LETTER': {
      const letter = isLetterId(item) ? index.letters.get(item) : undefined;
      if (letter === undefined) return null;
      const cue = letter.cueWord === null ? undefined : index.words.get(letter.cueWord);
      const cueOk =
        cue !== undefined &&
        cue.firstSound === letter.phoneme &&
        view.audio.has(cue.id) &&
        view.audio.has('phr:jak');
      task = {
        ...base,
        exercise: 'E1_INTRO_LETTER',
        graded: false,
        letter: letter.id,
        glyph: letter.glyph,
        cueWord: cueOk ? cue.id : null,
        image: cueOk ? cue.image : null,
        touches: params.exercises.e1Touches,
        prompt: e1Prompt(letter, cueOk ? cue : null),
        display: [letter.glyph],
      };
      break;
    }
    case 'E2_FIND_LETTER':
    case 'E5_FIND_SYLLABLE': {
      const kindOk = req.exercise === 'E2_FIND_LETTER' ? isLetterId(item) : isSyllableId(item);
      if (!kindOk) return null;
      const ids = choose(req.isNew || easy, optionCount(req, view), !req.isNew && !easy);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      const options = list.map((id) => textOption(view, id));
      task = {
        ...base,
        exercise: req.exercise,
        options,
        correctIndex,
        prompt: findPrompt(itemAudioKey(item, index)),
        display: options.map((o) => o.text ?? ''),
      };
      break;
    }
    case 'E3_FIRST_LETTER': {
      if (!isLetterId(item)) return null;
      const cue = playableCue(index.e3CueWords.get(item) ?? [], view, rng);
      if (cue === undefined) return null;
      const ids = choose(req.isNew, optionCount(req, view), !req.isNew);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      const options = list.map((id) => textOption(view, id));
      task = {
        ...base,
        exercise: 'E3_FIRST_LETTER',
        cueWord: cue.id,
        image: cue.image,
        options,
        correctIndex,
        prompt: e3Prompt(cue),
        display: options.map((o) => o.text ?? ''),
      };
      break;
    }
    case 'E4_BLEND': {
      const syllable = isSyllableId(item) ? index.syllables.get(item) : undefined;
      if (syllable === undefined) return null;
      const parts: [TaskOption, TaskOption] = [
        textOption(view, syllable.blend[0]),
        textOption(view, syllable.blend[1]),
      ];
      const ids = choose(req.isNew, optionCount(req, view), false);
      let question: E4Question | null = null;
      if (ids !== null) {
        const placed = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
        question = {
          prompt: findPrompt(syllable.id),
          options: placed.list.map((id) => textOption(view, id)),
          correctIndex: placed.correctIndex,
        };
      }
      // an intro may be a demo only; a review E4 must ask the question
      if (question === null && req.introduces === null) return null;
      task = {
        ...base,
        exercise: 'E4_BLEND',
        graded: question !== null,
        parts,
        demo: e4Demo(syllable, index),
        question,
        prompt: [...E4_PROMPT],
        display: [
          parts[0].text ?? '',
          parts[1].text ?? '',
          ...(question === null ? [syllable.text] : question.options.map((o) => o.text ?? '')),
        ],
      };
      break;
    }
    case 'E6_BUILD_WORD': {
      const word = isWordId(item) ? index.words.get(item) : undefined;
      if (word === undefined || word.parts.length < 2) return null;
      const extra = chooseExtraTile(word.id, view, rng, req.exclude);
      const tileIds: ItemId[] = extra === null ? [...word.parts] : [...word.parts, extra];
      const order = shuffle(
        tileIds.map((_, i) => i),
        rng,
      );
      const tiles = order.map((i) => {
        const id = tileIds[i] ?? item;
        return textOption(view, id, itemAudioKey(id, index));
      });
      task = {
        ...base,
        exercise: 'E6_BUILD_WORD',
        image: word.image,
        tiles,
        solution: word.parts.map((_, slot) => order.indexOf(slot)),
        prompt: e6Prompt(word),
        display: tiles.map((t) => t.text ?? ''),
      };
      break;
    }
    case 'E7_READ_MATCH': {
      const word = isWordId(item) ? index.words.get(item) : undefined;
      if (word === undefined) return null;
      const distractors = chooseE7Distractors(word.id, view, rng, req.exclude);
      if (distractors === null) return null;
      const { list, correctIndex } = placeCorrect(
        word.id,
        distractors,
        req.blockedCorrectIndex,
        rng,
      );
      task = {
        ...base,
        exercise: 'E7_READ_MATCH',
        text: word.text,
        options: list.map((id) => ({
          item: id,
          text: null,
          image: index.words.get(id)?.image ?? null,
          audio: null,
        })),
        correctIndex,
        hint: word.parts.map((part) => itemAudioKey(part, index)),
        reward: [word.id],
        prompt: [...E7_PROMPT],
        display: [word.text],
      };
      break;
    }
    case 'E0_FIRST_SOUND_PIC': {
      const phoneme = isPhonemeId(item) ? index.phonemes.get(item) : undefined;
      if (phoneme === undefined) return null;
      const cue = playableCue(phoneme.cueWords, view, rng);
      if (cue === undefined) return null;
      const box = view.progress[item]?.box ?? 0;
      const count = req.optionCount ?? (box >= params.e0.threeOptionsFromBox ? 3 : 2);
      const ids = choose(false, count, false);
      if (ids === null) return null;
      const { list, correctIndex } = placeCorrect(item, ids.slice(1), req.blockedCorrectIndex, rng);
      task = {
        ...base,
        exercise: 'E0_FIRST_SOUND_PIC',
        cueWord: cue.id,
        image: cue.image,
        options: list.map((id) => ({
          item: id,
          text: null,
          image: null,
          audio: itemAudioKey(id, index),
        })),
        correctIndex,
        prompt: e0Prompt(cue),
        display: [],
      };
      break;
    }
  }
  const needs = requiredAudio(task, index, params);
  if (!canPlay(needs, view.audio)) return null;
  return { ...task, requiredAudio: needs };
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/taskBuilder.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  37 passed (37)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/taskBuilder.ts tests/engine/taskBuilder.test.ts
git commit -m "feat(engine): add the task builder"
```


### Task 19: Session start, resume check and today's session (G16, G25)

**Files:**
- Create: `src/engine/sessionStart.ts`
- Test: `tests/engine/sessionStart.test.ts`

`sessionForToday` (G16 / G25), `startSession` (the items due at the start are the scheduled ones,
G5) and `canResume` (a stored session resumes only the same day, unended, with state version 1 and
every planned item still in the content, so a reload or an app update never resumes a broken
state).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/sessionStart.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { indexContent } from '../../src/content/index';
import { createRng } from '../../src/engine/rng';
import { canResume, sessionForToday, startSession, taskItems } from '../../src/engine/sessionStart';
import type {
  EngineSettings,
  LocalDate,
  SessionRecord,
  SessionStartInput,
  SessionState,
} from '../../src/engine/types';
import {
  CONTENT,
  EARLIER,
  PARAMS,
  TODAY,
  TOMORROW,
  YESTERDAY,
  ctxOf,
  deepFreeze,
  e2Task,
  entry,
  item,
  progressOf,
  sessionRecord,
  sessionState,
} from './fixtures';

const settings = (extraSessionDate: LocalDate | null): EngineSettings => ({
  sessionLength: 'normal',
  knownLetters: [],
  extraSessionDate,
});

const rec = (
  kind: 'regular' | 'extra',
  endedAt: number | null,
  date: LocalDate = TODAY,
): SessionRecord =>
  sessionRecord({ kind, date, endedAt, endReason: endedAt === null ? null : 'complete' });

describe('sessionForToday (G16, G25)', () => {
  it.each([
    ['nothing yet', 'regular', [], null],
    ['an unfinished session today', 'resume', [rec('regular', null)], null],
    ['an unfinished session yesterday', 'regular', [rec('regular', null, YESTERDAY)], null],
    ['the regular session done', 'doneForToday', [rec('regular', 5)], null],
    ['regular done, extra allowed today', 'extra', [rec('regular', 5)], TODAY],
    ['regular done, extra allowed yesterday', 'doneForToday', [rec('regular', 5)], YESTERDAY],
    ['the extra session done', 'doneForToday', [rec('regular', 5), rec('extra', 9)], TODAY],
  ] as const)('%s -> %s', (_, expected, sessions, extra) => {
    expect(sessionForToday(TODAY, sessions, settings(extra))).toBe(expected);
  });
});

function input(overrides: Partial<SessionStartInput> = {}): SessionStartInput {
  return {
    id: 's1',
    kind: 'regular',
    today: TODAY,
    now: 1000,
    seed: 7,
    length: 'normal',
    progress: {},
    attempts: [],
    sessions: [],
    ...overrides,
  };
}

describe('startSession', () => {
  const progress = deepFreeze(
    progressOf(
      item('letter:a', { dueDate: TODAY }),
      item('letter:o', { dueDate: EARLIER }),
      item('letter:u', { dueDate: TOMORROW }),
    ),
  );

  it('schedules the items due today or overdue (G5) and plans nothing yet', () => {
    const state = startSession(ctxOf(), input({ progress }));
    expect(state.scheduledAtStart).toEqual(['letter:a', 'letter:o']);
    expect(state.tasks).toEqual([]);
    expect(state).toMatchObject({
      version: 1,
      id: 's1',
      kind: 'regular',
      date: TODAY,
      length: 'normal',
      startedAt: 1000,
      rngState: createRng(7).state(),
      warmupTarget: PARAMS.session.warmupTasks,
      checkpoint: null,
      block: null,
      end: null,
      forceEasy: false,
    });
  });

  it('survives a JSON round trip unchanged', () => {
    const state = startSession(ctxOf(), input({ progress }));
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('taskItems', () => {
  it('lists the target and every option', () => {
    expect(taskItems(e2Task())).toEqual(['letter:a', 'letter:a', 'letter:o']);
  });
});

describe('canResume', () => {
  const ctx = ctxOf();
  const state: SessionState = sessionState({ tasks: [entry(e2Task(), null)] });
  const json = (s: SessionState): SessionState => JSON.parse(JSON.stringify(s)) as SessionState;

  it('resumes the same day', () => {
    expect(canResume(ctx, json(state), TODAY)).toBe(true);
  });

  it('does not resume on another day, after the end, or for another state version', () => {
    expect(canResume(ctx, state, TOMORROW)).toBe(false);
    expect(canResume(ctx, { ...state, end: { reason: 'complete' } }, TODAY)).toBe(false);
    const v2 = JSON.parse(JSON.stringify({ ...state, version: 2 })) as SessionState;
    expect(canResume(ctx, v2, TODAY)).toBe(false);
  });

  it('does not resume when the content no longer has an item of a planned task', () => {
    const index = indexContent({
      ...CONTENT,
      letters: CONTENT.letters.filter((l) => l.id !== 'letter:o'),
    });
    expect(canResume({ ...ctx, index }, state, TODAY)).toBe(false);
  });

  it('does not resume a state with an item id the content cannot know', () => {
    const old = JSON.parse(
      JSON.stringify(state).replaceAll('"letter:o"', '"glyph:o"'),
    ) as SessionState;
    expect(canResume(ctx, old, TODAY)).toBe(false);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/sessionStart.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/sessionStart.test.ts` with `Error: Cannot find module '../../src/engine/sessionStart' imported from …/tests/engine/sessionStart.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/sessionStart.ts`:

```ts
import { itemExists } from './ids';
import { isDue, progressRecords } from './leitner';
import { createRng } from './rng';
import type {
  EngineContext,
  EngineSettings,
  ItemId,
  LocalDate,
  SessionRecord,
  SessionStartInput,
  SessionState,
  Task,
} from './types';

/** What the Start screen may open today (G16/G25). */
export type TodaySession = 'regular' | 'extra' | 'resume' | 'doneForToday';

/**
 * The first matching rule decides: an unfinished session today -> resume; no regular session
 * today -> regular; the parent allowed an extra session for today and none ran -> extra;
 * otherwise doneForToday. Unfinished sessions of earlier days are ignored.
 */
export function sessionForToday(
  today: LocalDate,
  sessions: readonly SessionRecord[],
  settings: EngineSettings,
): TodaySession {
  const todays = sessions.filter((s) => s.date === today);
  if (todays.some((s) => s.endedAt === null)) return 'resume';
  if (!todays.some((s) => s.kind === 'regular')) return 'regular';
  if (settings.extraSessionDate === today && !todays.some((s) => s.kind === 'extra')) {
    return 'extra';
  }
  return 'doneForToday';
}

/** Every item a task names or shows: target, introduced item, options, E4 parts, E6 tiles. */
export function taskItems(task: Task): ItemId[] {
  const out: ItemId[] = [task.target];
  if (task.introduces !== null) out.push(task.introduces);
  if ('options' in task) out.push(...task.options.map((o) => o.item));
  if (task.exercise === 'E4_BLEND') {
    out.push(...task.parts.map((o) => o.item));
    if (task.question !== null) out.push(...task.question.options.map((o) => o.item));
  }
  if (task.exercise === 'E6_BUILD_WORD') out.push(...task.tiles.map((o) => o.item));
  return out;
}

/** Item ids the current content can know (a stored state may come from an older app version). */
const ITEM_ID = /^(?:letter|syl|word|phon):/;

/**
 * Resume check after a reload or an app update: state version 1, the same day, not ended, and
 * every item of every planned task still in the content. When false, the caller ends the old
 * session record and starts a new session; progress and attempts were saved after each answer.
 */
export function canResume(ctx: EngineContext, state: SessionState, today: LocalDate): boolean {
  if (state.version !== 1 || state.date !== today || state.end !== null) return false;
  return state.tasks.every(({ task }) =>
    taskItems(task).every((id) => ITEM_ID.test(id) && itemExists(ctx.index, id)),
  );
}

/**
 * A new session: nothing planned yet. Items due today (or overdue) at the start are the
 * "scheduled" ones whose first answer of the day may raise the box (G5).
 */
export function startSession(ctx: EngineContext, input: SessionStartInput): SessionState {
  return {
    version: 1,
    id: input.id,
    kind: input.kind,
    date: input.today,
    length: input.length,
    startedAt: input.now,
    rngState: createRng(input.seed).state(),
    progress: input.progress,
    attempts: input.attempts,
    sessions: input.sessions,
    scheduledAtStart: progressRecords(input.progress)
      .filter((p) => isDue(p, input.today))
      .map((p) => p.id),
    tasks: [],
    errors: {},
    removed: [],
    requeue: [],
    masteredInSession: [],
    forceEasy: false,
    warmupTarget: ctx.params.session.warmupTasks,
    checkpoint: null,
    block: null,
    lateStartPending: false,
    end: null,
  };
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/sessionStart.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  14 passed (14)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/sessionStart.ts tests/engine/sessionStart.test.ts
git commit -m "feat(engine): add session start, resume check and today's session"
```


### Task 20: Answers, in-session errors and the session record (G15)

**Files:**
- Create: `src/engine/sessionAnswer.ts`
- Test: `tests/engine/sessionAnswer.test.ts`

`answerTask` introduces the item of an intro, grades with the G5 day ledger, emits events and
applies the in-session error rule of G15: `secondTry` +1, `wrong` +2; at 2 the item leaves the
session and the next task is easy; a box-0 item answered non-correct comes back later the same
session; a correct answer takes it out of the requeue. `AttemptLog` holds one entry per attempt
(decision 17): `answerTask` throws when two attempts of a result share an `attemptNo`, because
`['sessionId', 'taskIndex', 'attemptNo']` is the key of the attempts store (Task 27).
`sessionRecordOf` builds the session record (§11.6) that the app upserts after every answer and
at the end.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/sessionAnswer.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { answerTask, sessionRecordOf } from '../../src/engine/sessionAnswer';
import type {
  AnswerResult,
  AttemptLog,
  E1Task,
  SessionState,
  SessionTaskEntry,
  StartDecision,
  Task,
  TaskAnswer,
} from '../../src/engine/types';
import {
  EARLIER,
  TODAY,
  TOMORROW,
  attempt,
  ctxOf,
  deepFreeze,
  e0Task,
  e2Task,
  item,
  progressOf,
  sessionState,
} from './fixtures';

function e1Task(overrides: Partial<E1Task> = {}): E1Task {
  return {
    id: 's1#0',
    index: 0,
    exercise: 'E1_INTRO_LETTER',
    target: 'letter:m',
    graded: false,
    isNew: true,
    introduces: 'letter:m',
    step: 'step:m',
    scheduled: true,
    source: 'new',
    prompt: ['phr:to_jest_literka', 'ph:m', 'phr:jak', 'word:mis'],
    requiredAudio: [],
    display: ['M'],
    letter: 'letter:m',
    glyph: 'M',
    cueWord: 'word:mis',
    image: 'IMG_MIS',
    touches: 3,
    ...overrides,
  };
}

const pending = (task: Task): SessionTaskEntry => ({ task, result: null });
const done = (task: Task, answer: TaskAnswer): SessionTaskEntry => ({
  task,
  result: { taskId: task.id, answer, attempts: [], at: 0 },
});

function answer(state: SessionState, grade: TaskAnswer, attempts: AttemptLog[] = []): AnswerResult {
  const last = state.tasks.at(-1);
  if (last === undefined) throw new Error('no task');
  return answerTask(ctxOf(), state, { taskId: last.task.id, answer: grade, attempts, at: 5 });
}

/** The state after `result`, with one more pending task. */
function then(result: AnswerResult, task: Task): SessionState {
  return deepFreeze({ ...result.state, tasks: [...result.state.tasks, pending(task)] });
}

describe('answerTask: validation', () => {
  it('throws when the result is not for the pending task', () => {
    const ctx = ctxOf();
    const result = { taskId: 's1#0', answer: 'correct' as const, attempts: [], at: 0 };
    expect(() => answerTask(ctx, sessionState(), result)).toThrow(/not the pending task/);
    const answered = sessionState({ tasks: [done(e2Task(), 'correct')] });
    expect(() => answerTask(ctx, answered, result)).toThrow(/not the pending task/);
    const other = sessionState({ tasks: [pending(e2Task())] });
    expect(() => answerTask(ctx, other, { ...result, taskId: 's1#9' })).toThrow(/not the pending/);
  });

  it('throws when the answer does not fit the task', () => {
    expect(() => answer(sessionState({ tasks: [pending(e1Task())] }), 'correct')).toThrow(
      /does not fit/,
    );
    expect(() => answer(sessionState({ tasks: [pending(e2Task())] }), 'ungraded')).toThrow(
      /does not fit/,
    );
  });

  it('throws when two attempts share an attemptNo (one entry per attempt)', () => {
    const state = sessionState({ tasks: [pending(e2Task())] });
    expect(() => answer(state, 'correct', [attempt(), attempt()])).toThrow(/one entry per attempt/);
  });
});

describe('answerTask: introduction and grading', () => {
  it('introduces the item of an intro with an engine record and an event', () => {
    const r = answer(deepFreeze(sessionState({ tasks: [pending(e1Task())] })), 'ungraded');
    const record = item('letter:m', { introducedAt: TODAY });
    expect(r.changed).toEqual([record]);
    expect(r.state.progress['letter:m']).toEqual(record);
    expect(r.events).toEqual([{ type: 'introduced', item: 'letter:m', step: 'step:m' }]);
  });

  it('grades a graded intro right away: correct -> box 1, due tomorrow (G5)', () => {
    const task = e0Task({ introduces: 'phon:k' });
    const r = answer(deepFreeze(sessionState({ tasks: [pending(task)] })), 'correct');
    expect(r.changed).toHaveLength(1);
    expect(r.changed[0]).toMatchObject({ id: 'phon:k', box: 1, dueDate: TOMORROW });
    expect(r.events).toEqual([
      { type: 'introduced', item: 'phon:k', step: null },
      { type: 'boxChanged', item: 'phon:k', from: 0, to: 1 },
    ]);
  });

  it('raises a scheduled item once a day and reports its first mastery once', () => {
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 2, correctDays: [EARLIER] })),
        tasks: [pending(e2Task())],
      }),
    );
    const first = answer(state, 'correct');
    expect(first.changed[0]).toMatchObject({ box: 3, masteredAt: TODAY });
    expect(first.events).toEqual([
      { type: 'boxChanged', item: 'letter:a', from: 2, to: 3 },
      { type: 'mastered', item: 'letter:a' },
    ]);
    expect(first.state.masteredInSession).toEqual(['letter:a']);
    const second = answer(then(first, e2Task({ id: 's1#3', index: 3 })), 'correct');
    expect(second.events).toEqual([]);
    expect(second.state.masteredInSession).toEqual(['letter:a']);
  });

  it('does not raise an item that was not scheduled', () => {
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 2 })),
        tasks: [pending(e2Task({ scheduled: false }))],
      }),
    );
    const r = answer(state, 'correct');
    expect(r.changed[0]?.box).toBe(2);
    expect(r.events).toEqual([]);
  });

  it('appends the attempts and stores the result', () => {
    const attempts = [attempt({ correct: false, chosen: 'letter:o' }), attempt({ attemptNo: 2 })];
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 1 })),
        attempts: [attempt({ date: EARLIER })],
        tasks: [pending(e2Task())],
      }),
    );
    const r = answer(state, 'secondTry', attempts);
    expect(r.logged).toEqual(attempts);
    expect(r.state.attempts).toEqual([...state.attempts, ...attempts]);
    expect(r.state.tasks[0]?.result).toEqual({
      taskId: 's1#0',
      answer: 'secondTry',
      attempts,
      at: 5,
    });
  });
});

describe('answerTask: in-session errors (G15)', () => {
  const boxZero = (task: Task) =>
    deepFreeze(sessionState({ progress: progressOf(item('letter:a')), tasks: [pending(task)] }));

  it('a wrong answer removes the item, forces an easy task and empties its requeue', () => {
    const state = deepFreeze({ ...boxZero(e2Task()), requeue: ['letter:a' as const] });
    const r = answer(state, 'wrong');
    expect(r.state.errors).toEqual({ 'letter:a': 2 });
    expect(r.state.removed).toEqual(['letter:a']);
    expect(r.state.requeue).toEqual([]);
    expect(r.state.forceEasy).toBe(true);
    expect(r.events).toContainEqual({ type: 'leftSession', item: 'letter:a' });
  });

  it('two second tries remove the item', () => {
    const first = answer(boxZero(e2Task()), 'secondTry');
    expect(first.state.removed).toEqual([]);
    const second = answer(then(first, e2Task({ id: 's1#3', index: 3 })), 'secondTry');
    expect(second.state.removed).toEqual(['letter:a']);
    expect(second.state.forceEasy).toBe(true);
  });

  it('requeues a box-0 item after a non-correct answer; a correct answer takes it out', () => {
    const first = answer(boxZero(e2Task()), 'hinted');
    expect(first.state.requeue).toEqual(['letter:a']);
    expect(first.state.removed).toEqual([]);
    const second = answer(then(first, e2Task({ id: 's1#3', index: 3 })), 'correct');
    expect(second.state.requeue).toEqual([]);
  });

  it('does not requeue an item above box 0', () => {
    const state = deepFreeze(
      sessionState({
        progress: progressOf(item('letter:a', { box: 2 })),
        tasks: [pending(e2Task())],
      }),
    );
    expect(answer(state, 'hinted').state.requeue).toEqual([]);
  });
});

describe('sessionRecordOf (§11.6)', () => {
  const decision = (kind: 'newStep' | 'continueStep'): StartDecision => ({
    kind,
    step: 'step:m',
    items: ['letter:m'],
  });

  it('counts answered tasks; graded and correct leave out E0 and ungraded tasks', () => {
    const state = sessionState({
      tasks: [
        done(e1Task(), 'ungraded'),
        done(e2Task({ id: 's1#1', index: 1 }), 'correct'),
        done(e2Task({ id: 's1#2', index: 2 }), 'wrong'),
        done(e0Task({ id: 's1#3', index: 3 }), 'correct'),
        pending(e2Task({ id: 's1#4', index: 4 })),
      ],
    });
    expect(sessionRecordOf(state, null)).toMatchObject({
      tasks: 4,
      graded: 2,
      correct: 1,
      e0: { total: 1, correct: 1 },
      introduced: ['letter:m'],
    });
  });

  it('sets newStep or continuedStep only once a block task has been answered', () => {
    const block = { decision: decision('newStep'), queue: [] };
    const before = sessionState({ block, tasks: [pending(e1Task())] });
    expect(sessionRecordOf(before, null).newStep).toBeNull();
    const after = sessionState({ block, tasks: [done(e1Task(), 'ungraded')] });
    expect(sessionRecordOf(after, null)).toMatchObject({ newStep: 'step:m', continuedStep: null });
    const continued = { ...after, block: { decision: decision('continueStep'), queue: [] } };
    expect(sessionRecordOf(continued, null)).toMatchObject({
      newStep: null,
      continuedStep: 'step:m',
    });
  });

  it('has no end reason while the session is not ended (G25)', () => {
    const state = sessionState({ end: { reason: 'timeLimit' } });
    expect(sessionRecordOf(state, null)).toMatchObject({ endedAt: null, endReason: null });
    expect(sessionRecordOf(state, 99)).toMatchObject({ endedAt: 99, endReason: 'timeLimit' });
    expect(sessionRecordOf(sessionState(), 99).endReason).toBe('complete');
  });

  it('copies the identity, the checkpoint and the items mastered in the session', () => {
    const state = sessionState({ masteredInSession: ['letter:a'], startedAt: 7 });
    expect(sessionRecordOf(state, null)).toMatchObject({
      id: 's1',
      date: TODAY,
      kind: 'regular',
      length: 'normal',
      startedAt: 7,
      checkpoint: null,
      mastered: ['letter:a'],
    });
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/sessionAnswer.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/sessionAnswer.test.ts` with `Error: Cannot find module '../../src/engine/sessionAnswer' imported from …/tests/engine/sessionAnswer.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/sessionAnswer.ts`:

```ts
import { itemKindOf } from '../content/index';
import { applyAnswer, newProgress } from './leitner';
import type {
  AnswerResult,
  EngineContext,
  EngineEvent,
  EpochMs,
  ItemId,
  ItemProgress,
  SessionRecord,
  SessionState,
  TaskGrade,
  TaskResult,
} from './types';

/** Wrong taps a task grade adds to its item's in-session error count (G15). */
const ERRORS: Readonly<Record<TaskGrade, number>> = {
  correct: 0,
  hinted: 0,
  secondTry: 1,
  wrong: 2,
};

/**
 * Applies the answer of the pending task. Introduces task.introduces (engine record), grades a
 * graded task with the G5 day ledger, counts in-session errors (G15): at maxErrorsPerItem the
 * item leaves the session and the next task is easy; a box-0 item answered non-correct comes
 * back later in the session (requeue); a correct answer takes it out of the requeue.
 * Throws when the result is not for the pending task or does not fit it (a grade for an
 * ungraded task, "ungraded" for a graded one, or two attempts with one attemptNo: the attempts
 * store keeps one entry per attempt).
 */
export function answerTask(
  ctx: EngineContext,
  state: SessionState,
  result: TaskResult,
): AnswerResult {
  const pending = state.tasks.at(-1);
  if (pending === undefined || pending.result !== null || pending.task.id !== result.taskId) {
    throw new Error(`answerTask: ${result.taskId} is not the pending task`);
  }
  const task = pending.task;
  if (task.graded === (result.answer === 'ungraded')) {
    throw new Error(`answerTask: answer "${result.answer}" does not fit task ${task.id}`);
  }
  const attemptNos = new Set(result.attempts.map((a) => a.attemptNo));
  if (attemptNos.size !== result.attempts.length) {
    throw new Error(`answerTask: task ${task.id} logs one entry per attempt (attemptNo)`);
  }
  const progress: Partial<Record<ItemId, ItemProgress>> = { ...state.progress };
  const changed = new Map<ItemId, ItemProgress>();
  const events: EngineEvent[] = [];
  if (task.introduces !== null && progress[task.introduces] === undefined) {
    const record = newProgress(
      task.introduces,
      itemKindOf(task.introduces),
      state.date,
      'engine',
      ctx.params,
    );
    progress[record.id] = record;
    changed.set(record.id, record);
    events.push({ type: 'introduced', item: record.id, step: task.step });
  }
  let { errors, removed, requeue, forceEasy, masteredInSession } = state;
  const before = progress[task.target];
  if (result.answer !== 'ungraded' && before !== undefined) {
    const after = applyAnswer(
      before,
      result.answer,
      { today: state.date, scheduled: task.scheduled },
      ctx.params,
    );
    progress[after.id] = after;
    changed.set(after.id, after);
    if (after.box !== before.box) {
      events.push({ type: 'boxChanged', item: after.id, from: before.box, to: after.box });
    }
    if (before.masteredAt === null && after.masteredAt !== null) {
      events.push({ type: 'mastered', item: after.id });
      masteredInSession = [...masteredInSession, after.id];
    }
    const count = (errors[after.id] ?? 0) + ERRORS[result.answer];
    errors = { ...errors, [after.id]: count };
    if (count >= ctx.params.session.maxErrorsPerItem && !removed.includes(after.id)) {
      removed = [...removed, after.id];
      requeue = requeue.filter((id) => id !== after.id);
      forceEasy = true;
      events.push({ type: 'leftSession', item: after.id });
    } else if (result.answer === 'correct') {
      requeue = requeue.filter((id) => id !== after.id);
    } else if (after.box === 0 && !requeue.includes(after.id)) {
      requeue = [...requeue, after.id];
    }
  }
  return {
    state: {
      ...state,
      progress,
      attempts: [...state.attempts, ...result.attempts],
      tasks: [...state.tasks.slice(0, -1), { task, result }],
      errors,
      removed,
      requeue,
      forceEasy,
      masteredInSession,
    },
    changed: [...changed.values()],
    logged: result.attempts,
    events,
  };
}

/**
 * The session record so far (§11.6). The app upserts it with endedAt null after every answer, so
 * an interrupted session still counts its new step for the day, and with the end time once the
 * reward is shown (G25: only then the session counts as done).
 */
export function sessionRecordOf(state: SessionState, endedAt: EpochMs | null): SessionRecord {
  const answered = state.tasks.filter((e) => e.result !== null);
  let graded = 0;
  let correct = 0;
  let e0Total = 0;
  let e0Correct = 0;
  for (const { task, result } of answered) {
    if (!task.graded || result === null || result.answer === 'ungraded') continue;
    const right = result.answer === 'correct' ? 1 : 0;
    if (task.exercise === 'E0_FIRST_SOUND_PIC') {
      e0Total += 1;
      e0Correct += right;
    } else {
      graded += 1;
      correct += right;
    }
  }
  const decision = state.block?.decision;
  const blockAnswered = answered.some((e) => e.task.source === 'new');
  const step = (kind: 'newStep' | 'continueStep') =>
    blockAnswered && decision?.kind === kind ? decision.step : null;
  return {
    id: state.id,
    date: state.date,
    kind: state.kind,
    length: state.length,
    startedAt: state.startedAt,
    endedAt,
    endReason: endedAt === null ? null : (state.end?.reason ?? 'complete'),
    tasks: answered.length,
    graded,
    correct,
    newStep: step('newStep'),
    continuedStep: step('continueStep'),
    introduced: answered.flatMap((e) => (e.task.introduces === null ? [] : [e.task.introduces])),
    e0: { total: e0Total, correct: e0Correct },
    checkpoint: state.checkpoint,
    mastered: state.masteredInSession,
  };
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/sessionAnswer.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  16 passed (16)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/sessionAnswer.ts tests/engine/sessionAnswer.test.ts
git commit -m "feat(engine): apply answers and build the session record"
```


### Task 21: New-material block (§6.6)

**Files:**
- Create: `src/engine/block.ts`
- Test: `tests/engine/block.test.ts`

The new-material block of a checkpoint decision (§6.6): intros in order, practice interleaved
(vowel 3, consonant 2, syllable 2, capped by `maxAppearancesNew - 1`), cut at 10 tasks (6 short).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/block.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeBlock } from '../../src/engine/block';
import type { BlockEntry, ItemId, StartDecision } from '../../src/engine/types';
import { INDEX, PARAMS } from './fixtures';

const decision = (...items: ItemId[]): StartDecision => ({
  kind: 'newStep',
  step: 'step:m',
  items,
});

/** "+M" = intro of M, "M" = practice of M; ids without their prefix. */
const show = (queue: readonly BlockEntry[]): string[] =>
  queue.map((e) => `${e.intro ? '+' : ''}${e.item.slice(e.item.indexOf(':') + 1)}`);

describe('makeBlock (§6.6)', () => {
  it('interleaves intros and practice, cut at 10 tasks in a normal session', () => {
    const block = makeBlock(
      INDEX,
      PARAMS,
      decision('letter:m', 'syl:ma', 'syl:mo', 'syl:mu'),
      'normal',
    );
    expect(show(block.queue)).toEqual([
      '+m',
      '+ma',
      'm',
      '+mo',
      'ma',
      '+mu',
      'mo',
      'mu',
      'm',
      'ma',
    ]);
    expect(block.decision).toEqual(decision('letter:m', 'syl:ma', 'syl:mo', 'syl:mu'));
  });

  it('cuts the block at 6 tasks in a short session', () => {
    const block = makeBlock(INDEX, PARAMS, decision('letter:m', 'syl:ma', 'syl:mo'), 'short');
    expect(show(block.queue)).toEqual(['+m', '+ma', 'm', '+mo', 'ma', 'mo']);
  });

  it('practises a vowel 3 times', () => {
    expect(show(makeBlock(INDEX, PARAMS, decision('letter:a'), 'normal').queue)).toEqual([
      '+a',
      'a',
      'a',
      'a',
    ]);
  });

  it('continues a family with 2 practice tasks per syllable', () => {
    const block = makeBlock(INDEX, PARAMS, decision('syl:mi', 'syl:me', 'syl:my'), 'normal');
    expect(show(block.queue)).toEqual(['+mi', '+me', 'mi', '+my', 'me', 'my', 'mi', 'me', 'my']);
  });

  it('keeps intro + practice within maxAppearancesNew', () => {
    const params = { ...PARAMS, session: { ...PARAMS.session, maxAppearancesNew: 2 } };
    expect(show(makeBlock(INDEX, params, decision('letter:a'), 'normal').queue)).toEqual([
      '+a',
      'a',
    ]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/block.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/block.test.ts` with `Error: Cannot find module '../../src/engine/block' imported from …/tests/engine/block.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/block.ts`:

```ts
import { isLetterId } from './ids';
import type {
  BlockEntry,
  ContentIndex,
  EngineParams,
  ItemId,
  NewBlock,
  SessionLength,
  StartDecision,
} from './types';

/**
 * The new-material block of a checkpoint decision (§6.6): one intro per selected item, in order;
 * after intro k one practice of item k-1, then one of the last item, then round-robin until each
 * item has its practice count (pacing.practice: vowel / consonant / syllable, capped so that
 * intro + practice stay within maxAppearancesNew); cut to pacing.blockMaxTasks.
 */
export function makeBlock(
  index: ContentIndex,
  params: EngineParams,
  decision: StartDecision,
  length: SessionLength,
): NewBlock {
  const { practice } = params.pacing;
  const practiceOf = (id: ItemId): number => {
    if (!isLetterId(id)) return practice.syllable;
    return index.letters.get(id)?.vowel === true ? practice.vowel : practice.consonant;
  };
  const cap = params.session.maxAppearancesNew - 1;
  const left = new Map(decision.items.map((id) => [id, Math.min(practiceOf(id), cap)]));
  const queue: BlockEntry[] = [];
  const practiceEntry = (id: ItemId | undefined): void => {
    const n = id === undefined ? 0 : (left.get(id) ?? 0);
    if (id === undefined || n <= 0) return;
    queue.push({ item: id, intro: false });
    left.set(id, n - 1);
  };
  decision.items.forEach((id, k) => {
    queue.push({ item: id, intro: true });
    practiceEntry(decision.items[k - 1]);
  });
  practiceEntry(decision.items.at(-1));
  while ([...left.values()].some((n) => n > 0)) {
    for (const id of decision.items) practiceEntry(id);
  }
  return { decision, queue: queue.slice(0, params.pacing.blockMaxTasks[length]) };
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/block.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  5 passed (5)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/block.ts tests/engine/block.test.ts
git commit -m "feat(engine): plan the new-material block"
```


### Task 22: Planner core: spacing, exercise choice, warm-up, easy tasks (G15, G27)

**Files:**
- Create: `src/engine/planner.ts`
- Test: `tests/engine/planner.test.ts`

The planner core used by every task: the planning view (items new today, confusions, E0
status), the G15 spacing and appearance limits, the blocked correct position (G13: the position
of the last 2 tasks when both had the answer there, decision 33), exercise choice with the soft
G27 type cap and the soft "no 4th same exercise in a row" rule, the warm-up (SPEC §5.1: mastered
items first, the most overdue first; else the highest box) and easy / ending tasks (letters and
syllables without errors in this session, 2 options). `planEnding` tries an easy task within the
G15 limits first; when none qualifies it allows one appearance over the cap, and then also 1 task
between instead of 2 (decision 37).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/planner.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  blockedCorrectIndex,
  canAppear,
  makePlanner,
  planEasy,
  planEnding,
  planWarmup,
  planningView,
  tryCandidates,
} from '../../src/engine/planner';
import type { Planner } from '../../src/engine/planner';
import { createRng } from '../../src/engine/rng';
import { buildTask } from '../../src/engine/taskBuilder';
import type {
  EngineParams,
  ExerciseId,
  ItemId,
  ItemProgress,
  SessionState,
  SessionTaskEntry,
} from '../../src/engine/types';
import {
  EARLIER,
  M_FAMILY,
  PARAMS,
  TODAY,
  VOWEL_IDS,
  attempt,
  ctxOf,
  deepFreeze,
  e2Task,
  entry,
  item,
  masteredItem,
  progressOf,
  sessionRecord,
  sessionState,
  viewOf,
} from './fixtures';

/** Vowels, M and its family learned long ago (box 2), MAMA seen before. */
const LEARNED: readonly ItemProgress[] = [
  ...[...VOWEL_IDS, 'letter:m' as const, ...M_FAMILY].map((id) => item(id, { box: 2 })),
  item('word:mama', { box: 2 }),
];

/** A real task of `exercise` on `target` at `index`, already answered "correct". */
function past(target: ItemId, exercise: ExerciseId, index: number): SessionTaskEntry {
  const task = buildTask(
    {
      item: target,
      exercise,
      source: 'review',
      index,
      sessionId: 's1',
      scheduled: true,
      isNew: false,
      introduces: null,
      step: null,
      optionCount: null,
      blockedCorrectIndex: null,
      exclude: new Set(),
    },
    viewOf(progressOf(...LEARNED)),
    createRng(index + 1),
  );
  if (task === null) throw new Error(`cannot build ${exercise} ${target}`);
  return { task, result: { taskId: task.id, answer: 'correct', attempts: [], at: 0 } };
}

const targets = (...ids: ItemId[]): SessionTaskEntry[] =>
  ids.map((id, index) => past(id, 'E2_FIND_LETTER', index));

function planner(state: Partial<SessionState>, params: EngineParams = PARAMS, seed = 1): Planner {
  const base = sessionState({ progress: progressOf(...LEARNED), ...state });
  return makePlanner(ctxOf(undefined, params), deepFreeze(base), createRng(seed));
}

describe('planningView', () => {
  it('marks engine items introduced today as new, not parent-known letters (Z4)', () => {
    const view = planningView(
      ctxOf(),
      sessionState({
        progress: progressOf(
          item('letter:a', { introducedAt: TODAY }),
          item('letter:o', { introducedAt: TODAY, introducedBy: 'parent' }),
          item('letter:u', { introducedAt: EARLIER }),
        ),
      }),
    );
    expect([...view.newToday]).toEqual(['letter:a']);
  });

  it('reads confusions from the attempts and the E0 status from earlier sessions', () => {
    const e0Session = (n: number) =>
      sessionRecord({ id: `r${n}`, startedAt: n, e0: { total: 2, correct: 2 } });
    const view = planningView(
      ctxOf(),
      sessionState({
        attempts: [attempt({ correct: false, chosen: 'letter:o' })],
        sessions: [e0Session(1), e0Session(2), e0Session(3)],
      }),
    );
    expect(view.confusions.get('letter:a')?.get('letter:o')).toBe(1);
    expect(view.e0Done).toBe(true);
  });
});

describe('canAppear (G15)', () => {
  it('needs at least 2 other tasks since the last appearance', () => {
    const pl = planner({ tasks: targets('letter:a', 'letter:o', 'letter:u') });
    expect(canAppear(pl, 'letter:a')).toBe(true);
    expect(canAppear(pl, 'letter:o')).toBe(false);
    expect(canAppear(pl, 'letter:u')).toBe(false);
    expect(canAppear(pl, 'letter:i')).toBe(true);
  });

  it('never lets a removed item appear', () => {
    expect(canAppear(planner({ removed: ['letter:i'] }), 'letter:i')).toBe(false);
  });

  it('caps appearances at 3, and at 5 for an item new today', () => {
    const tasks = targets(
      'letter:a',
      'letter:o',
      'letter:u',
      'letter:a',
      'letter:o',
      'letter:u',
      'letter:a',
      'letter:o',
      'letter:u',
    );
    expect(canAppear(planner({ tasks }), 'letter:a')).toBe(false);
    const fresh = progressOf(...LEARNED, item('letter:a', { introducedAt: TODAY }));
    expect(canAppear(planner({ tasks, progress: fresh }), 'letter:a')).toBe(true);
  });
});

describe('blockedCorrectIndex (G13, decision 33)', () => {
  const choiceAt = (index: number, correctIndex: number): SessionTaskEntry =>
    entry(e2Task({ id: `s1#${String(index)}`, index, correctIndex }), 'correct');

  it('blocks a position only after maxSamePositionInRow tasks in a row had it', () => {
    expect(blockedCorrectIndex(sessionState(), PARAMS)).toBeNull();
    const once = sessionState({ tasks: [choiceAt(0, 1)] });
    expect(blockedCorrectIndex(once, PARAMS)).toBeNull();
    const twice = sessionState({ tasks: [choiceAt(0, 1), choiceAt(1, 1)] });
    expect(blockedCorrectIndex(twice, PARAMS)).toBe(1);
    const mixed = sessionState({ tasks: [choiceAt(0, 0), choiceAt(1, 1)] });
    expect(blockedCorrectIndex(mixed, PARAMS)).toBeNull();
    const literal: EngineParams = {
      ...PARAMS,
      session: { ...PARAMS.session, maxSamePositionInRow: 1 },
    };
    expect(blockedCorrectIndex(once, literal)).toBe(1);
  });

  it('reads an E4 question; a task without a question ends the run', () => {
    const blend = past('syl:ma', 'E4_BLEND', 1);
    const question = blend.task.exercise === 'E4_BLEND' ? blend.task.question : null;
    if (question === null) throw new Error('no E4 question');
    const blends = sessionState({ tasks: [choiceAt(0, question.correctIndex), blend] });
    expect(blockedCorrectIndex(blends, PARAMS)).toBe(question.correctIndex);
    const build = past('word:mama', 'E6_BUILD_WORD', 2);
    const broken = sessionState({ tasks: [choiceAt(0, 1), choiceAt(1, 1), build] });
    expect(blockedCorrectIndex(broken, PARAMS)).toBeNull();
  });
});

describe('tryCandidates', () => {
  it('skips candidates without a task and returns the first buildable one', () => {
    const task = tryCandidates(planner({}), [
      { item: 'word:mis', source: 'fill' },
      { item: 'letter:a', source: 'fill' },
    ]);
    expect(task?.target).toBe('letter:a');
    expect(task?.source).toBe('fill');
  });

  it('defers a 4th task of the same exercise in a row while another can be planned', () => {
    const pl = planner({ tasks: targets('letter:o', 'letter:u', 'letter:i') });
    const task = tryCandidates(pl, [
      { item: 'letter:y', source: 'fill' },
      { item: 'syl:ma', source: 'fill' },
    ]);
    expect(task?.exercise).toBe('E5_FIND_SYLLABLE');
  });

  it('plans the 4th task of the same exercise when nothing else can be planned', () => {
    const pl = planner({ tasks: targets('letter:o', 'letter:u', 'letter:i') });
    expect(tryCandidates(pl, [{ item: 'letter:y', source: 'fill' }])?.exercise).toBe(
      'E2_FIND_LETTER',
    );
  });

  it('prefers the practice types in use once 4 are used (G27, soft)', () => {
    const tasks = [
      past('letter:a', 'E2_FIND_LETTER', 0),
      past('letter:o', 'E3_FIRST_LETTER', 1),
      past('syl:mo', 'E5_FIND_SYLLABLE', 2),
      past('word:mama', 'E6_BUILD_WORD', 3),
    ];
    const progress = progressOf(...LEARNED, item('syl:ma', { box: 1 }));
    const candidate = [{ item: 'syl:ma' as const, source: 'review' as const }];
    expect(tryCandidates(planner({ tasks, progress }), candidate)?.exercise).toBe(
      'E5_FIND_SYLLABLE',
    );
    const loose = { ...PARAMS, session: { ...PARAMS.session, maxExerciseTypes: 5 } };
    expect(tryCandidates(planner({ tasks, progress }, loose), candidate)?.exercise).toBe(
      'E4_BLEND',
    );
  });

  it('never offers an item removed from the session (G15)', () => {
    const offered = new Set<ItemId>();
    for (let seed = 1; seed <= 30; seed++) {
      const task = tryCandidates(planner({ removed: ['letter:o'] }, PARAMS, seed), [
        { item: 'letter:a', source: 'fill' },
      ]);
      expect(task?.exercise).toBe('E2_FIND_LETTER');
      for (const o of task !== null && 'options' in task ? task.options : []) offered.add(o.item);
    }
    expect(offered.has('letter:o')).toBe(false);
    expect(offered.has('letter:u')).toBe(true);
  });

  it('plans an intro as E1 for a letter and E4 for a syllable', () => {
    const progress = progressOf(...LEARNED.filter((p) => p.id !== 'syl:mu'));
    const pl = planner({ progress });
    const letter = tryCandidates(pl, [{ item: 'letter:l', source: 'new', introduces: true }]);
    expect(letter).toMatchObject({ exercise: 'E1_INTRO_LETTER', introduces: 'letter:l' });
    const syllable = tryCandidates(pl, [{ item: 'syl:mu', source: 'new', introduces: true }]);
    expect(syllable).toMatchObject({ exercise: 'E4_BLEND', introduces: 'syl:mu', isNew: true });
  });
});

describe('planWarmup (SPEC §5.1, G8, G15)', () => {
  it('takes mastered items first, the most overdue first, with 2 options', () => {
    const progress = progressOf(
      masteredItem('letter:a', { dueDate: TODAY }),
      masteredItem('letter:o', { dueDate: EARLIER }),
      item('letter:u', { box: 2 }),
    );
    const task = planWarmup(planner({ progress }));
    expect(task).toMatchObject({ target: 'letter:o', source: 'warmup' });
    expect(task !== null && 'options' in task ? task.options : []).toHaveLength(2);
  });

  it('takes the highest box first when nothing is mastered', () => {
    const progress = progressOf(
      item('letter:a', { box: 1 }),
      item('letter:o', { box: 2 }),
      item('letter:u'),
    );
    expect(planWarmup(planner({ progress }))?.target).toBe('letter:o');
  });

  it('has nothing to offer when nothing is introduced (G8)', () => {
    expect(planWarmup(planner({ progress: {} }))).toBeNull();
  });

  it('never offers an item new today as an option', () => {
    const progress = progressOf(
      item('letter:a', { box: 2 }),
      item('letter:o', { box: 2 }),
      item('letter:u', { introducedAt: TODAY }),
    );
    for (let seed = 1; seed <= 30; seed++) {
      const task = planWarmup(planner({ progress }, PARAMS, seed));
      const options = task !== null && 'options' in task ? task.options.map((o) => o.item) : [];
      expect(options).not.toContain('letter:u');
    }
  });
});

describe('planEasy', () => {
  const progress = progressOf(
    item('letter:a', { box: 2 }),
    masteredItem('letter:o'),
    item('letter:u', { box: 1 }),
  );

  it('skips items with errors in this session, then takes mastered, then the highest box', () => {
    expect(planEasy(planner({ progress }), 'easy')?.target).toBe('letter:o');
    const task = planEasy(planner({ progress, errors: { 'letter:o': 1 } }), 'easy');
    expect(task).toMatchObject({ target: 'letter:a', source: 'easy' });
    expect(task !== null && 'options' in task ? task.options : []).toHaveLength(2);
  });

  it('plans the ending task the same way', () => {
    expect(planEasy(planner({ progress }), 'ending')).toMatchObject({
      target: 'letter:o',
      source: 'ending',
      exercise: 'E2_FIND_LETTER',
    });
  });

  it('lets the ending task go one appearance over the cap when nothing else qualifies', () => {
    const order: ItemId[] = ['letter:o', 'letter:a', 'letter:u'];
    const tasks = targets(...order, ...order, ...order);
    expect(planEasy(planner({ progress, tasks }), 'ending')).toBeNull();
    expect(planEnding(planner({ progress, tasks }))).toMatchObject({
      target: 'letter:o',
      source: 'ending',
    });
  });

  it('lets the ending task follow its item after 1 other task when nothing else qualifies', () => {
    const tasks = targets('letter:u', 'letter:o', 'letter:a');
    const errors = { 'letter:u': 1 };
    expect(planEasy(planner({ progress, tasks, errors }), 'ending')).toBeNull();
    expect(planEnding(planner({ progress, tasks, errors }))).toMatchObject({
      target: 'letter:o',
      source: 'ending',
    });
  });
});

describe('task flags (G5)', () => {
  it('marks a task scheduled when its item was due at the start or is new today', () => {
    const review = [{ item: 'letter:a' as const, source: 'review' as const }];
    const plain = tryCandidates(planner({}), review);
    expect(plain).toMatchObject({ id: 's1#0', index: 0, scheduled: false, isNew: false });
    const due = tryCandidates(planner({ scheduledAtStart: ['letter:a'] }), review);
    expect(due?.scheduled).toBe(true);
    const fresh = progressOf(...LEARNED, item('letter:a', { introducedAt: TODAY }));
    const isNew = tryCandidates(planner({ progress: fresh }), [
      { item: 'letter:a', source: 'new' },
    ]);
    expect(isNew).toMatchObject({ scheduled: true, isNew: true, introduces: null });
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/planner.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/planner.test.ts` with `Error: Cannot find module '../../src/engine/planner' imported from …/tests/engine/planner.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/planner.ts`:

```ts
import { exercisesFor } from './eligibility';
import { isLetterId } from './ids';
import { itemState, progressRecords } from './leitner';
import { confusions, e0Status } from './stats';
import { buildTask } from './taskBuilder';
import type {
  EngineContext,
  EngineParams,
  ExerciseId,
  ItemId,
  ItemProgress,
  PlanningView,
  Rng,
  SessionState,
  StepId,
  Task,
  TaskSource,
} from './types';

/**
 * Working set of one nextTask call. `state` is replaced (never mutated) while planning: the block
 * queue is consumed and the checkpoint stored. `view` is fixed: progress does not change while a
 * task is planned.
 */
export interface Planner {
  readonly ctx: EngineContext;
  state: SessionState;
  readonly view: PlanningView;
  readonly rng: Rng;
  /** Index of the task being planned. */
  readonly i: number;
  /** Due (or new) at the session start: the first answer of the day may raise the box (G5). */
  readonly scheduled: ReadonlySet<ItemId>;
}

/** A possible task target and why it is planned. */
export interface Candidate {
  item: ItemId;
  source: TaskSource;
  /** A block intro: E1 for a letter, E4 for a syllable. */
  introduces?: boolean;
  step?: StepId | null;
  /** Options override (options.easy for warm-up, easy and ending tasks). */
  optionCount?: number | null;
}

/** Items introduced today by the engine are "new today" (parent-known letters are not, Z4). */
export function planningView(ctx: EngineContext, state: SessionState): PlanningView {
  const newToday = new Set<ItemId>(
    progressRecords(state.progress)
      .filter((p) => p.introducedAt === state.date && p.introducedBy === 'engine')
      .map((p) => p.id),
  );
  return {
    index: ctx.index,
    params: ctx.params,
    audio: ctx.audio,
    today: state.date,
    progress: state.progress,
    newToday,
    confusions: confusions(state.attempts, state.date, ctx.params),
    e0Done: e0Status(state.sessions, ctx.params).done,
  };
}

export function makePlanner(ctx: EngineContext, state: SessionState, rng: Rng): Planner {
  return {
    ctx,
    state,
    view: planningView(ctx, state),
    rng,
    i: state.tasks.length,
    scheduled: new Set(state.scheduledAtStart),
  };
}

/** Tasks of this session that target the item. */
export function appearances(state: SessionState, id: ItemId): number {
  return state.tasks.filter(({ task }) => task.target === id).length;
}

/**
 * G15: an item can be the next target when it has not left the session, is below its appearance
 * cap (maxAppearancesNew for items new today) and has had at least `session.minGap` other tasks
 * since its last appearance (so never the same target twice in a row). Only the ending task
 * relaxes this (decision 37): `extraAppearances` more appearances and `minGap` 1.
 */
export function canAppear(
  pl: Planner,
  id: ItemId,
  extraAppearances = 0,
  minGap = pl.ctx.params.session.minGap,
): boolean {
  const s = pl.ctx.params.session;
  if (pl.state.removed.includes(id)) return false;
  const cap = pl.view.newToday.has(id) ? s.maxAppearancesNew : s.maxAppearances;
  if (appearances(pl.state, id) >= cap + extraAppearances) return false;
  const last = pl.state.tasks.findLastIndex(({ task }) => task.target === id);
  return last < 0 || pl.i - last - 1 >= minGap;
}

/** Correct position of a choice task or E4 question; null for E1, E6 and a demo-only E4. */
function correctIndexOf(task: Task): number | null {
  if ('correctIndex' in task) return task.correctIndex;
  if (task.exercise === 'E4_BLEND' && task.question !== null) return task.question.correctIndex;
  return null;
}

/**
 * G13 (decision 33): the position the next correct answer must not take: the one the last
 * session.maxSamePositionInRow tasks all had, else null. A task without a question ends the run.
 * With 1 this is G13 word for word; with 2 a 2-option task is not forced to alternate.
 */
export function blockedCorrectIndex(state: SessionState, params: EngineParams): number | null {
  const n = params.session.maxSamePositionInRow;
  const run = state.tasks.slice(-n).map(({ task }) => correctIndexOf(task));
  const first = run[0];
  if (run.length < n || first === undefined || first === null) return null;
  return run.every((position) => position === first) ? first : null;
}

/** The exercise of the last task and how many tasks in a row used it. */
function exerciseRun(state: SessionState): { exercise: ExerciseId | null; count: number } {
  const exercise = state.tasks.at(-1)?.task.exercise ?? null;
  let count = 0;
  for (let k = state.tasks.length - 1; k >= 0; k--) {
    if (state.tasks[k]?.task.exercise !== exercise) break;
    count += 1;
  }
  return { exercise, count };
}

/** Intros (E1), the E0 side path and reading (E7) do not count against the type cap (G27). */
const UNCAPPED: ReadonlySet<ExerciseId> = new Set<ExerciseId>([
  'E0_FIRST_SOUND_PIC',
  'E1_INTRO_LETTER',
  'E7_READ_MATCH',
]);

function buildCandidate(pl: Planner, candidate: Candidate, exercise: ExerciseId): Task | null {
  const id = candidate.item;
  const introduces = candidate.introduces === true || pl.state.progress[id] === undefined;
  const isNew = introduces || pl.view.newToday.has(id);
  return buildTask(
    {
      item: id,
      exercise,
      source: candidate.source,
      index: pl.i,
      sessionId: pl.state.id,
      scheduled: isNew || pl.scheduled.has(id),
      isNew,
      introduces: introduces ? id : null,
      step: candidate.step ?? null,
      optionCount: candidate.optionCount ?? null,
      blockedCorrectIndex: blockedCorrectIndex(pl.state, pl.ctx.params),
      exclude: new Set(pl.state.removed),
    },
    pl.view,
    pl.rng,
  );
}

/**
 * The first buildable task from the candidates, in order. Exercises of one candidate are tried
 * least used first; once session.maxExerciseTypes practice types are in use, the used ones come
 * first (G27, soft). A 4th task of the same exercise in a row is only planned when nothing else
 * can be (session.maxSameExerciseInRow, soft).
 */
export function tryCandidates(pl: Planner, candidates: readonly Candidate[]): Task | null {
  const s = pl.ctx.params.session;
  const run = exerciseRun(pl.state);
  const used = new Map<ExerciseId, number>();
  for (const { task } of pl.state.tasks) {
    used.set(task.exercise, (used.get(task.exercise) ?? 0) + 1);
  }
  const practiceTypes = [...used.keys()].filter((e) => !UNCAPPED.has(e)).length;
  const capReached = practiceTypes >= s.maxExerciseTypes;
  const rank = (e: ExerciseId): number =>
    (capReached && !UNCAPPED.has(e) && !used.has(e) ? 1000 : 0) + (used.get(e) ?? 0);
  const deferred: { candidate: Candidate; exercise: ExerciseId }[] = [];
  for (const candidate of candidates) {
    const exercises: readonly ExerciseId[] =
      candidate.introduces === true
        ? [isLetterId(candidate.item) ? 'E1_INTRO_LETTER' : 'E4_BLEND']
        : exercisesFor(candidate.item, pl.view, candidate.source);
    for (const exercise of [...exercises].sort((a, b) => rank(a) - rank(b))) {
      if (run.exercise === exercise && run.count >= s.maxSameExerciseInRow) {
        deferred.push({ candidate, exercise });
        continue;
      }
      const task = buildCandidate(pl, candidate, exercise);
      if (task !== null) return task;
    }
  }
  for (const { candidate, exercise } of deferred) {
    const task = buildCandidate(pl, candidate, exercise);
    if (task !== null) return task;
  }
  return null;
}

/** Introduced letters, syllables and words that are not new today (warm-up, easy, fill). */
export function settledItems(pl: Planner): ItemProgress[] {
  return progressRecords(pl.state.progress).filter(
    (p) => p.kind !== 'phoneme' && !pl.view.newToday.has(p.id),
  );
}

const isMastered = (pl: Planner, p: ItemProgress): boolean =>
  itemState(p, pl.ctx.params) === 'mastered';

/**
 * Easy task after an item left the session, or the ending task (SPEC §5.1): a letter or syllable
 * with no error in this session, mastered first, then the highest box, then the fewest
 * appearances; 2 options with no new-today option (E2 / E5).
 */
export function planEasy(
  pl: Planner,
  source: 'easy' | 'ending',
  extraAppearances = 0,
  minGap = pl.ctx.params.session.minGap,
): Task | null {
  const appeared = (p: ItemProgress) => appearances(pl.state, p.id);
  const items = settledItems(pl)
    .filter(
      (p) =>
        p.kind !== 'word' &&
        (pl.state.errors[p.id] ?? 0) === 0 &&
        canAppear(pl, p.id, extraAppearances, minGap),
    )
    .sort(
      (a, b) =>
        Number(isMastered(pl, b)) - Number(isMastered(pl, a)) ||
        b.box - a.box ||
        appeared(a) - appeared(b),
    );
  return tryCandidates(
    pl,
    items.map((p) => ({ item: p.id, source, optionCount: pl.ctx.params.options.easy })),
  );
}

/**
 * The ending task (SPEC §5.1 pt 5: the session always ends with an easy task; decision 37):
 * planEasy first. When no easy item qualifies, this last task may be one appearance over the G15
 * cap, and then also follow its item's last appearance after 1 other task instead of
 * `session.minGap`. Every other rule stays: no item that left the session, none with an error in
 * this session, never the previous task's target, 2 options and no new-today option.
 */
export function planEnding(pl: Planner): Task | null {
  return planEasy(pl, 'ending') ?? planEasy(pl, 'ending', 1) ?? planEasy(pl, 'ending', 1, 1);
}

/**
 * Warm-up (SPEC §5.1, G8, G15): mastered items first, the most overdue first; then the others,
 * the highest box first. 2 options with no new-today option. Null when nothing qualifies.
 */
export function planWarmup(pl: Planner): Task | null {
  const items = settledItems(pl).filter((p) => p.kind !== 'word' && canAppear(pl, p.id));
  const mastered = items
    .filter((p) => isMastered(pl, p))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.box - a.box);
  const others = items
    .filter((p) => !isMastered(pl, p))
    .sort((a, b) => b.box - a.box || a.dueDate.localeCompare(b.dueDate));
  return tryCandidates(
    pl,
    [...mastered, ...others].map((p) => ({
      item: p.id,
      source: 'warmup',
      optionCount: pl.ctx.params.options.easy,
    })),
  );
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/planner.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  22 passed (22)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/planner.ts tests/engine/planner.test.ts
git commit -m "feat(engine): add the planner core"
```


### Task 23: Candidate lists and block tasks

**Files:**
- Create: `src/engine/candidates.ts`
- Test: `tests/engine/candidates.test.ts`

The candidate lists of the main planning step in their order (requeue, E0, due reviews with the
G15 2:1 learning/high mix, consolidation of failing gate items, first words, confusions, fill) and
the block task, which consumes the block queue and runs at most 2 block tasks in a row.
`firstWordCandidates` returns nothing in an extra session or after a checkpoint that found a weak
day or the brake (G6, decision 27).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/candidates.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  blockTask,
  confusedCandidates,
  consolidateCandidates,
  dueCandidates,
  e0Candidates,
  fillCandidates,
  firstWordCandidates,
  requeueCandidates,
} from '../../src/engine/candidates';
import { makePlanner } from '../../src/engine/planner';
import type { Candidate, Planner } from '../../src/engine/planner';
import { createRng } from '../../src/engine/rng';
import type {
  ItemId,
  NewBlock,
  ProgressMap,
  SessionState,
  SessionTaskEntry,
  TaskSource,
} from '../../src/engine/types';
import {
  EARLIER,
  M_FAMILY,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  YESTERDAY,
  attempt,
  ctxOf,
  deepFreeze,
  e0Task,
  e2Task,
  item,
  masteredItem,
  passingItem,
  progressOf,
  recentOf,
  sessionRecord,
  sessionState,
} from './fixtures';

function planner(state: Partial<SessionState>): Planner {
  return makePlanner(ctxOf(), deepFreeze(sessionState(state)), createRng(1));
}

/** Answered E2-shaped tasks on `targets` at indexes 0, 1, 2, ... with the given source. */
function history(source: TaskSource, ...targets: ItemId[]): SessionTaskEntry[] {
  return targets.map((target, index) => {
    const task = e2Task({ id: `s1#${index}`, index, target, source });
    return { task, result: { taskId: task.id, answer: 'correct', attempts: [], at: 0 } };
  });
}

const items = (candidates: readonly Candidate[]): ItemId[] => candidates.map((c) => c.item);

describe('dueCandidates (G15 review mix)', () => {
  it('offers items due at the start, not new today, not yet graded today', () => {
    const progress = progressOf(
      item('letter:a', { box: 1 }),
      item('letter:o', {
        box: 1,
        day: { date: TODAY, startBox: 1, graded: 1, rose: false, dropped: false },
      }),
      item('letter:u', { box: 1 }),
      item('letter:i', { introducedAt: TODAY }),
    );
    const pl = planner({
      progress,
      scheduledAtStart: ['letter:a', 'letter:o', 'letter:i'],
    });
    expect(items(dueCandidates(pl))).toEqual(['letter:a']);
    expect(dueCandidates(pl).every((c) => c.source === 'review')).toBe(true);
  });

  it('interleaves 2 learning items (lowest box first) with 1 high item (most overdue first)', () => {
    const progress = progressOf(
      item('letter:a', { box: 2 }),
      item('letter:o', { box: 0 }),
      masteredItem('letter:u', { dueDate: EARLIER }),
      item('letter:i', { box: 4, dueDate: YESTERDAY }),
    );
    const scheduledAtStart: ItemId[] = ['letter:a', 'letter:o', 'letter:u', 'letter:i'];
    const first = planner({ progress, scheduledAtStart });
    expect(items(dueCandidates(first))).toEqual(['letter:o', 'letter:a', 'letter:u', 'letter:i']);
    const third = planner({
      progress,
      scheduledAtStart,
      tasks: history('review', 'letter:e', 'letter:y'),
    });
    expect(items(dueCandidates(third))).toEqual(['letter:u', 'letter:i', 'letter:o', 'letter:a']);
  });
});

describe('consolidateCandidates', () => {
  it('offers the failing gate items of the current level, the fewest first attempts first', () => {
    const progress = progressOf(
      passingItem('letter:a'),
      item('letter:o', { recent: recentOf('11') }),
      item('letter:u', { recent: recentOf('1') }),
      passingItem('letter:i'),
      item('letter:e', { introducedAt: TODAY }),
    );
    const candidates = consolidateCandidates(planner({ progress }));
    expect(items(candidates)).toEqual(['letter:u', 'letter:o']);
    expect(candidates.every((c) => c.source === 'consolidate')).toBe(true);
  });
});

describe('e0Candidates (G8 side path)', () => {
  const e0Done = [1, 2, 3].map((n) =>
    sessionRecord({ id: `r${n}`, startedAt: n, e0: { total: 2, correct: 2 } }),
  );

  it('offers nothing once the side path is done', () => {
    expect(e0Candidates(planner({ sessions: e0Done }))).toEqual([]);
  });

  it('plans up to 2 E0 tasks in a normal session and 1 in a short one', () => {
    const tasks: SessionTaskEntry[] = [{ task: e0Task(), result: null }];
    expect(e0Candidates(planner({ tasks })).length).toBeGreaterThan(0);
    expect(e0Candidates(planner({ tasks, length: 'short' }))).toEqual([]);
  });

  it('takes due phonemes first, then unseen ones; an extra session only reviews', () => {
    const progress: ProgressMap = progressOf(
      item('phon:l', { box: 1 }),
      item('phon:k', { box: 1, dueDate: TOMORROW }),
    );
    expect(items(e0Candidates(planner({ progress })))).toEqual(['phon:l', 'phon:m', 'phon:k']);
    expect(items(e0Candidates(planner({ progress, kind: 'extra' })))).toEqual(['phon:l', 'phon:k']);
  });
});

describe('firstWordCandidates (G7)', () => {
  const learned = [...VOWEL_IDS, 'letter:m' as const, ...M_FAMILY].map((id) =>
    item(id, { box: 2 }),
  );
  const progress = progressOf(...learned);

  it('offers available words never seen; none in an extra session', () => {
    expect(items(firstWordCandidates(planner({ progress })))).toEqual(['word:mama', 'word:emu']);
    const seen = progressOf(...learned, item('word:mama'));
    expect(items(firstWordCandidates(planner({ progress: seen })))).toEqual(['word:emu']);
    expect(firstWordCandidates(planner({ progress, kind: 'extra' }))).toEqual([]);
  });

  it('stops at 2 first words in a normal session and 1 in a short one', () => {
    const tasks = history('firstWord', 'word:lama');
    expect(firstWordCandidates(planner({ progress, tasks }))).not.toEqual([]);
    expect(firstWordCandidates(planner({ progress, tasks, length: 'short' }))).toEqual([]);
  });
});

describe('confusedCandidates (§5.3)', () => {
  it('offers introduced confused items, the most confused first', () => {
    const letters: ItemId[] = ['letter:a', 'letter:o', 'letter:u', 'letter:i'];
    const progress = progressOf(
      ...letters.map((id) => item(id, { box: 2 })),
      item('letter:e', { introducedAt: TODAY }),
    );
    const wrong = (target: ItemId, chosen: ItemId) =>
      attempt({ target, chosen, correct: false, date: YESTERDAY });
    const attempts = [
      wrong('letter:a', 'letter:o'),
      wrong('letter:u', 'letter:i'),
      wrong('letter:u', 'letter:i'),
      wrong('letter:y', 'letter:e'),
      wrong('phon:k', 'phon:l'),
    ];
    expect(items(confusedCandidates(planner({ progress, attempts })))).toEqual([
      'letter:u',
      'letter:i',
      'letter:a',
      'letter:o',
    ]);
  });
});

describe('fillCandidates', () => {
  it('offers mastered items first, then the least practised in this session', () => {
    const progress = progressOf(
      item('letter:o', { box: 1 }),
      masteredItem('letter:a'),
      item('letter:u'),
    );
    const tasks = history('review', 'letter:o', 'letter:e', 'letter:y');
    expect(items(fillCandidates(planner({ progress, tasks })))).toEqual([
      'letter:a',
      'letter:u',
      'letter:o',
    ]);
  });
});

describe('requeueCandidates', () => {
  it('offers the requeued items that may appear now', () => {
    const tasks = history('review', 'letter:o', 'letter:e', 'letter:a');
    const pl = planner({ requeue: ['letter:a', 'letter:o'], tasks });
    expect(requeueCandidates(pl)).toEqual([{ item: 'letter:o', source: 'requeue' }]);
  });
});

describe('blockTask (§6.6)', () => {
  const vowels = progressOf(...VOWEL_IDS.map((id) => item(id, { box: 2 })));
  const block = (...queue: NewBlock['queue']): NewBlock => ({
    decision: { kind: 'newStep', step: 'step:m', items: ['letter:m', 'syl:ma'] },
    queue,
  });

  it('plans the first intro and consumes it from the queue', () => {
    const pl = planner({
      progress: vowels,
      block: block({ item: 'letter:m', intro: true }, { item: 'syl:ma', intro: true }),
    });
    expect(blockTask(pl, false)).toMatchObject({
      exercise: 'E1_INTRO_LETTER',
      source: 'new',
      step: 'step:m',
    });
    expect(pl.state.block?.queue).toEqual([{ item: 'syl:ma', intro: true }]);
  });

  it('runs at most 2 block tasks in a row unless nothing else can be planned', () => {
    const state = {
      progress: vowels,
      tasks: history('new', 'letter:e', 'letter:y'),
      block: block({ item: 'letter:m', intro: true }),
    };
    expect(blockTask(planner(state), false)).toBeNull();
    expect(blockTask(planner(state), true)?.target).toBe('letter:m');
  });

  it('keeps practice waiting for its intro and drops practice that cannot be built', () => {
    const waiting = planner({ progress: vowels, block: block({ item: 'letter:m', intro: false }) });
    expect(blockTask(waiting, false)).toBeNull();
    expect(waiting.state.block?.queue).toEqual([{ item: 'letter:m', intro: false }]);
    const alone = planner({
      progress: progressOf(item('letter:a')),
      block: block({ item: 'letter:a', intro: false }),
    });
    expect(blockTask(alone, false)).toBeNull();
    expect(alone.state.block?.queue).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/candidates.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/candidates.test.ts` with `Error: Cannot find module '../../src/engine/candidates' imported from …/tests/engine/candidates.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/candidates.ts`:

```ts
import { isPhonemeId } from './ids';
import { itemState, progressRecords } from './leitner';
import { appearances, canAppear, settledItems, tryCandidates } from './planner';
import type { Candidate, Planner } from './planner';
import { availableWords, evaluateGate, programStatus } from './program';
import { shuffle } from './rng';
import type { PhonemeDef, SessionState, Task } from './types';

/** Box-0 items answered non-correct earlier in this session ("box 0 = same session"). */
export function requeueCandidates(pl: Planner): Candidate[] {
  return pl.state.requeue
    .filter((id) => canAppear(pl, id))
    .map((id) => ({ item: id, source: 'requeue' }));
}

/**
 * Due reviews: items scheduled at the start that are not new today and have no graded answer
 * today, interleaved reviewMix.learning (box below mastery.minBox, lowest box first) to
 * reviewMix.high (the most overdue first) - the G15 fix of "sort by box".
 */
export function dueCandidates(pl: Planner): Candidate[] {
  const { params } = pl.ctx;
  const pending = progressRecords(pl.state.progress).filter(
    (p) =>
      p.kind !== 'phoneme' &&
      pl.scheduled.has(p.id) &&
      !pl.view.newToday.has(p.id) &&
      p.day?.date !== pl.state.date &&
      canAppear(pl, p.id),
  );
  const learning = pending
    .filter((p) => p.box < params.mastery.minBox)
    .sort((a, b) => a.box - b.box || a.dueDate.localeCompare(b.dueDate));
  const high = pending
    .filter((p) => p.box >= params.mastery.minBox)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.box - a.box);
  const mix = params.session.reviewMix;
  const reviews = pl.state.tasks.filter(({ task }) => task.source === 'review').length;
  const highTurn = reviews % (mix.learning + mix.high) >= mix.learning;
  return (highTurn ? [...high, ...learning] : [...learning, ...high]).map((p) => ({
    item: p.id,
    source: 'review',
  }));
}

/** Gate items of the current level that do not pass yet, the fewest first attempts first. */
export function consolidateCandidates(pl: Planner): Candidate[] {
  const { index, params } = pl.ctx;
  const status = programStatus(index, pl.state.progress);
  return evaluateGate(index, pl.state.progress, status.currentLevel, params)
    .items.filter((g) => !g.pass && !pl.view.newToday.has(g.id) && canAppear(pl, g.id))
    .sort((a, b) => a.firstAttempts - b.firstAttempts || a.accuracy - b.accuracy)
    .map((g) => ({ item: g.id, source: 'consolidate' }));
}

/**
 * E0 side path (G8) until it is done: e0.tasksPerSession per session; due phonemes first, then
 * unseen ones (regular sessions only: an extra session introduces nothing), then the rest.
 */
export function e0Candidates(pl: Planner): Candidate[] {
  const { params, index } = pl.ctx;
  const state = pl.state;
  if (pl.view.e0Done) return [];
  const done = state.tasks.filter(({ task }) => task.exercise === 'E0_FIRST_SOUND_PIC').length;
  if (done >= params.e0.tasksPerSession[state.length]) return [];
  const phonemes = index.content.phonemes.filter(
    (p) => canAppear(pl, p.id) && (state.kind === 'regular' || state.progress[p.id] !== undefined),
  );
  const isPending = (p: PhonemeDef): boolean => {
    const record = state.progress[p.id];
    return record !== undefined && record.dueDate <= state.date && record.day?.date !== state.date;
  };
  const due = phonemes.filter(isPending);
  const unseen = phonemes.filter((p) => state.progress[p.id] === undefined);
  const rest = phonemes.filter((p) => !due.includes(p) && !unseen.includes(p));
  return [...shuffle(due, pl.rng), ...unseen, ...shuffle(rest, pl.rng)].map((p) => ({
    item: p.id,
    source: 'e0',
  }));
}

/**
 * First words (G7): available words never seen, up to maxFirstWords. None in extra sessions, and
 * none after a checkpoint that found a weak day or the brake (G6: no new material that day,
 * decision 27).
 */
export function firstWordCandidates(pl: Planner): Candidate[] {
  const { index, params } = pl.ctx;
  const state = pl.state;
  if (state.kind === 'extra') return [];
  const checkpoint = state.checkpoint;
  if (checkpoint?.weakDay === true || (checkpoint?.box0Items ?? 0) > params.brake.maxBox0Items) {
    return [];
  }
  const used = state.tasks.filter(({ task }) => task.source === 'firstWord').length;
  if (used >= params.session.maxFirstWords[state.length]) return [];
  return availableWords(index, state.progress, state.date, params)
    .filter((w) => state.progress[w] === undefined && canAppear(pl, w))
    .map((w) => ({ item: w, source: 'firstWord' }));
}

/** Confusion pairs of the last confusionWindowDays days, the most confused item first (§5.3). */
export function confusedCandidates(pl: Planner): Candidate[] {
  return [...pl.view.confusions.entries()]
    .map(([id, partners]) => ({ id, count: [...partners.values()].reduce((a, b) => a + b, 0) }))
    .filter(
      ({ id }) =>
        pl.state.progress[id] !== undefined &&
        !pl.view.newToday.has(id) &&
        !isPhonemeId(id) &&
        canAppear(pl, id),
    )
    .sort((a, b) => b.count - a.count)
    .map(({ id }) => ({ item: id, source: 'confused' }));
}

/** Fill: mastered items in random order, then the least practised in this session. */
export function fillCandidates(pl: Planner): Candidate[] {
  const { params } = pl.ctx;
  const items = settledItems(pl).filter((p) => canAppear(pl, p.id));
  const mastered = items.filter((p) => itemState(p, params) === 'mastered');
  const others = items
    .filter((p) => itemState(p, params) !== 'mastered')
    .sort((a, b) => appearances(pl.state, a.id) - appearances(pl.state, b.id) || a.box - b.box);
  return [...shuffle(mastered, pl.rng), ...others].map((p) => ({ item: p.id, source: 'fill' }));
}

/** New-material tasks at the end of the session so far. */
function blockRun(state: SessionState): number {
  let n = 0;
  for (let k = state.tasks.length - 1; k >= 0 && state.tasks[k]?.task.source === 'new'; k--) {
    n += 1;
  }
  return n;
}

/**
 * The next task of the new-material block (§6.6), consuming its queue: intros in order (an intro
 * that cannot be built is dropped), practice entries once their item is introduced and may
 * appear (dropped when no task can be built). At most session.maxNewInRow block tasks in a row,
 * unless `ignoreRun` (nothing else can be planned).
 */
export function blockTask(pl: Planner, ignoreRun: boolean): Task | null {
  const block = pl.state.block;
  if (block === null) return null;
  if (!ignoreRun && blockRun(pl.state) >= pl.ctx.params.session.maxNewInRow) return null;
  const queue = [...block.queue];
  const step = block.decision.step;
  let task: Task | null = null;
  for (let q = 0; q < queue.length && task === null; q++) {
    const entry = queue[q];
    if (entry === undefined) continue;
    if (!entry.intro) {
      if (pl.state.progress[entry.item] === undefined || !canAppear(pl, entry.item)) continue;
    }
    task = tryCandidates(pl, [{ item: entry.item, source: 'new', introduces: entry.intro, step }]);
    queue.splice(q, 1);
    q -= 1;
  }
  pl.state = { ...pl.state, block: { ...block, queue } };
  return task;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/candidates.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  14 passed (14)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/candidates.ts tests/engine/candidates.test.ts
git commit -m "feat(engine): add candidate lists and block tasks"
```


### Task 24: Session state machine: nextTask and the public session API (§5.1, G8, G15, G25, G27)

**Files:**
- Create: `src/engine/session.ts`
- Create (test helper): `tests/engine/drive.ts`
- Test: `tests/engine/session.test.ts`

`nextTask` (§11.3): the end and a pending task are returned again (resume is idempotent and does
not advance the RNG); the session ends at its length, after the ending task or at the time limit
(G25); the ending task comes in the last slot or 45 s before the limit, and also when nothing else
can be planned (SPEC §5.1 pt 5, decision 37: `planEnding`), so `noMaterial` means that not even an
easy ending task could be built; after an item leaves the session the next task is easy; then the
warm-up, the checkpoint after at most 2 more tasks (with late-start re-checks), the block and the
candidate lists; first words only after a checkpoint that found no weak day and no brake
(decision 27); nothing playable at task 0 ends with `needsParent` (G9). `session.ts` also
re-exports the rest of the public session API, so the app imports everything from
`src/engine/session`. `tests/engine/drive.ts` plays whole sessions for the tests.

- [ ] **Step 1: Write the failing test**

Create `tests/engine/drive.ts`:

```ts
/**
 * Plays whole sessions for the session tests: start input defaults and a loop that answers every
 * task until the session ends.
 */
import { answerTask, nextTask } from '../../src/engine/session';
import type {
  AttemptLog,
  EngineContext,
  SessionEndReason,
  SessionStartInput,
  SessionState,
  Task,
  TaskGrade,
} from '../../src/engine/types';
import { TODAY } from './fixtures';

export function startInput(overrides: Partial<SessionStartInput> = {}): SessionStartInput {
  return {
    id: 's1',
    kind: 'regular',
    today: TODAY,
    now: 0,
    seed: 7,
    length: 'normal',
    progress: {},
    attempts: [],
    sessions: [],
    ...overrides,
  };
}

export interface PlayedSession {
  state: SessionState;
  tasks: Task[];
  end: SessionEndReason;
}

/** How the child answers a graded task: its grade and the attempts to log (may be empty). */
export type Answerer = (
  task: Task,
  state: SessionState,
) => {
  grade: TaskGrade;
  attempts: readonly AttemptLog[];
};

export const allCorrect: Answerer = () => ({ grade: 'correct', attempts: [] });

/** Grades every graded task with `grade(task)`, logging no attempts. */
export function grading(grade: (task: Task) => TaskGrade): Answerer {
  return (task) => ({ grade: grade(task), attempts: [] });
}

/**
 * Plays `state` to its end: `msPerTask` of active time pass per planned task (25 s keeps the
 * time limit out of the way), ungraded tasks are answered "ungraded".
 */
export function playSession(
  ctx: EngineContext,
  state: SessionState,
  answer: Answerer = allCorrect,
  msPerTask = 25_000,
): PlayedSession {
  let current = state;
  const tasks: Task[] = [];
  for (let n = 0; n < 200; n++) {
    const next = nextTask(ctx, current, { activeMs: current.tasks.length * msPerTask });
    current = next.state;
    if (next.kind === 'end') return { state: current, tasks, end: next.reason };
    tasks.push(next.task);
    const { grade, attempts } = next.task.graded
      ? answer(next.task, current)
      : { grade: 'ungraded' as const, attempts: [] };
    current = answerTask(ctx, current, {
      taskId: next.task.id,
      answer: grade,
      attempts,
      at: n,
    }).state;
  }
  throw new Error('the session did not end within 200 tasks');
}
```

Create `tests/engine/session.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { answerTask, nextTask, sessionRecordOf, startSession } from '../../src/engine/session';
import type {
  EngineContext,
  ItemId,
  ItemProgress,
  ProgressMap,
  SessionState,
  Task,
} from '../../src/engine/types';
import { allCorrect, grading, playSession, startInput } from './drive';
import {
  EARLIER,
  L_FAMILY,
  M_FAMILY,
  PARAMS,
  TODAY,
  TOMORROW,
  VOWEL_IDS,
  ctxOf,
  deepFreeze,
  item,
  masteredItem,
  noAudio,
  passingItem,
  progressOf,
  recentOf,
  recordedOnlyPhonemes,
  sessionRecord,
} from './fixtures';

const ctx = ctxOf();
const start = (progress: ProgressMap, overrides: Parameters<typeof startInput>[0] = {}) =>
  deepFreeze(startSession(ctx, startInput({ progress, ...overrides })));

const options = (task: Task): ItemId[] =>
  'options' in task ? task.options.map((o) => o.item) : [];

/** The target and every item offered as a choice (options, E4 question options). */
const offered = (task: Task): ItemId[] => [
  task.target,
  ...options(task),
  ...(task.exercise === 'E4_BLEND' && task.question !== null
    ? task.question.options.map((o) => o.item)
    : []),
];

/** Vowels, M, L and their families learned long ago (box 2, due tomorrow). */
const LEARNED: readonly ItemProgress[] = [
  ...VOWEL_IDS,
  'letter:m' as const,
  'letter:l' as const,
  ...M_FAMILY,
  ...L_FAMILY,
].map((id) => passingItem(id));

describe('nextTask: start and resume', () => {
  it('returns the pending task again without advancing the RNG', () => {
    const first = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: 0 });
    const again = nextTask(ctx, first.state, { activeMs: 5000 });
    expect(again).toEqual(first);
  });

  it('continues identically after a JSON round trip between tasks', () => {
    let state: SessionState = start(progressOf(...LEARNED));
    for (let k = 0; k < 3; k++) {
      const next = nextTask(ctx, state, { activeMs: 0 });
      if (next.kind !== 'task') throw new Error('ended early');
      state = answerTask(ctx, next.state, {
        taskId: next.task.id,
        answer: next.task.graded ? 'correct' : 'ungraded',
        attempts: [],
        at: 0,
      }).state;
    }
    const restored = JSON.parse(JSON.stringify(state)) as SessionState;
    expect(nextTask(ctx, restored, { activeMs: 0 })).toEqual(nextTask(ctx, state, { activeMs: 0 }));
  });

  it('returns the end again once the session has ended', () => {
    const ended = deepFreeze({ ...start({}), end: { reason: 'noMaterial' as const } });
    expect(nextTask(ctx, ended, { activeMs: 0 })).toEqual({
      state: ended,
      kind: 'end',
      reason: 'noMaterial',
    });
  });
});

describe('nextTask: the first day (§12)', () => {
  it('introduces A, plays two E0 tasks and ends with noMaterial', () => {
    const played = playSession(ctx, start({}));
    expect(played.tasks.map((t) => `${t.exercise}:${t.target}`)).toEqual([
      'E1_INTRO_LETTER:letter:a',
      'E0_FIRST_SOUND_PIC:phon:k',
      'E0_FIRST_SOUND_PIC:phon:l',
    ]);
    expect(played.end).toBe('noMaterial');
    expect(played.state.checkpoint?.decision).toEqual({
      kind: 'newStep',
      step: 'step:a',
      items: ['letter:a'],
    });
  });

  it('plays one E0 task in a short session', () => {
    const played = playSession(ctx, start({}, { length: 'short' }));
    expect(played.tasks.map((t) => t.exercise)).toEqual(['E1_INTRO_LETTER', 'E0_FIRST_SOUND_PIC']);
  });

  it('ends at task 0 with needsParent when nothing can be played (G9)', () => {
    const silent: EngineContext = ctxOf(noAudio);
    const played = playSession(silent, deepFreeze(startSession(silent, startInput())));
    expect(played.tasks).toEqual([]);
    expect(played.end).toBe('needsParent');
  });
});

describe('nextTask: session shape (SPEC §5.1)', () => {
  it('warms up with 3 tasks of 2 options, mastered items first', () => {
    const progress = progressOf(
      ...LEARNED,
      masteredItem('letter:e', { dueDate: TODAY }),
      masteredItem('letter:y', { dueDate: TODAY }),
    );
    const played = playSession(ctx, start(progress));
    const warmup = played.tasks.slice(0, 3);
    expect(warmup.map((t) => t.source)).toEqual(['warmup', 'warmup', 'warmup']);
    expect(warmup.map((t) => options(t).length)).toEqual([2, 2, 2]);
    expect(
      warmup
        .slice(0, 2)
        .map((t) => t.target)
        .sort(),
    ).toEqual(['letter:e', 'letter:y']);
  });

  it('decides about new material after 3 warm-up and 2 review tasks, even with more items due', () => {
    const due = LEARNED.map((p) => ({ ...p, dueDate: TODAY }));
    const played = playSession(ctx, start(progressOf(...due)));
    expect(played.state.checkpoint?.atTaskIndex).toBe(5);
    expect(played.tasks.slice(3, 5).map((t) => t.source)).toEqual(['review', 'review']);
  });

  describe('the first consonant day (step M after the vowels)', () => {
    const vowels = progressOf(...VOWEL_IDS.map((id) => passingItem(id)));
    const played = playSession(ctx, start(vowels));
    const block = played.tasks.filter((t) => t.source === 'new');

    it('starts step M with the letter and 3 syllables', () => {
      expect(played.state.checkpoint?.decision).toEqual({
        kind: 'newStep',
        step: 'step:m',
        items: ['letter:m', 'syl:ma', 'syl:mo', 'syl:mu'],
      });
      expect(sessionRecordOf(played.state, null).newStep).toBe('step:m');
    });

    it('introduces each item before practising it', () => {
      for (const task of block) {
        const intro = block.find((t) => t.introduces === task.target);
        expect(intro, task.id).toBeDefined();
        expect(intro?.index ?? Infinity).toBeLessThanOrEqual(task.index);
      }
    });

    it('runs at most 2 block tasks in a row and at most 10 in all', () => {
      const sources = played.tasks.map((t) => (t.source === 'new' ? 'N' : '-')).join('');
      expect(sources).not.toContain('NNN');
      expect(block.length).toBeLessThanOrEqual(10);
    });

    it('shows the syllable intros as demos only and does not practise the new syllables', () => {
      const intros = block.filter((t) => t.exercise === 'E4_BLEND');
      expect(intros.map((t) => t.target)).toEqual(['syl:ma', 'syl:mo', 'syl:mu']);
      for (const t of intros) {
        expect(t.exercise === 'E4_BLEND' ? t.question : 'question').toBeNull();
        expect(t.graded).toBe(false);
      }
      expect(block.filter((t) => t.target.startsWith('syl:') && t.introduces === null)).toEqual([]);
    });
  });

  describe('late start', () => {
    // U needs 2 more first attempts to pass the gate: the checkpoint refuses, a later re-check starts Y
    const progress = progressOf(
      ...['letter:a', 'letter:o', 'letter:i', 'letter:e'].map((id) => passingItem(id as ItemId)),
      passingItem('letter:u', { box: 1, recent: recentOf('111') }),
    );

    it('starts the step later in the session and moves the checkpoint there', () => {
      const played = playSession(ctx, start(progress));
      const checkpoint = played.state.checkpoint;
      expect(checkpoint?.decision).toEqual({
        kind: 'newStep',
        step: 'step:y',
        items: ['letter:y'],
      });
      const intro = played.tasks.find((t) => t.exercise === 'E1_INTRO_LETTER');
      expect(checkpoint?.atTaskIndex).toBeGreaterThan(5);
      expect(intro?.index).toBe(checkpoint?.atTaskIndex);
      expect(played.tasks.some((t) => t.source === 'consolidate' && t.target === 'letter:u')).toBe(
        true,
      );
    });

    it('does not start without the late start rule', () => {
      const strict = ctxOf(undefined, {
        ...PARAMS,
        unlock: { ...PARAMS.unlock, lateStart: false },
      });
      const played = playSession(
        strict,
        deepFreeze(startSession(strict, startInput({ progress }))),
      );
      expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'gate' });
      expect(played.tasks.some((t) => t.exercise === 'E1_INTRO_LETTER')).toBe(false);
    });
  });
});

describe('nextTask: errors in the session (G15)', () => {
  it('removes an item after a wrong answer and makes the next task easy', () => {
    const played = playSession(
      ctx,
      start(progressOf(...LEARNED)),
      grading((task) => (task.index === 0 ? 'wrong' : 'correct')),
    );
    const [first, second, ...rest] = played.tasks;
    if (first === undefined || second === undefined) throw new Error('too short');
    expect(second.source).toBe('easy');
    expect(options(second)).toHaveLength(2);
    for (const task of [second, ...rest]) expect(offered(task)).not.toContain(first.target);
  });

  it('asks a box-0 item again after at least 2 other tasks', () => {
    const progress = progressOf(...LEARNED, item('letter:y', { introducedAt: EARLIER }));
    const played = playSession(
      ctx,
      start(progress),
      grading((task) =>
        task.target === 'letter:y' && task.source !== 'requeue' ? 'secondTry' : 'correct',
      ),
    );
    const first = played.tasks.find((t) => t.target === 'letter:y');
    const again = played.tasks.find((t) => t.source === 'requeue');
    expect(again?.target).toBe('letter:y');
    expect((again?.index ?? 0) - (first?.index ?? 0) - 1).toBeGreaterThanOrEqual(2);
  });
});

describe('nextTask: limits (G15)', () => {
  it('keeps appearances, spacing and the task count within the limits', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const played = playSession(ctx, start(progressOf(...LEARNED), { seed }));
      expect(played.tasks.length).toBeLessThanOrEqual(PARAMS.session.length.normal);
      const last = new Map<ItemId, number>();
      const count = new Map<ItemId, number>();
      // the ending task may follow its item after 1 other task and be one appearance over the
      // cap (decision 37)
      for (const task of played.tasks) {
        const before = last.get(task.target);
        const gap = task.source === 'ending' ? 1 : 2;
        if (before !== undefined) expect(task.index - before - 1).toBeGreaterThanOrEqual(gap);
        last.set(task.target, task.index);
        count.set(task.target, (count.get(task.target) ?? 0) + 1);
      }
      const ending = played.tasks.find((t) => t.source === 'ending')?.target;
      for (const [id, n] of count) expect(n).toBeLessThanOrEqual(id === ending ? 4 : 3);
    }
  });

  it('ends with an easy task when the material runs out (SPEC §5.1)', () => {
    const vowels = ['letter:a', 'letter:o', 'letter:u', 'letter:i'] as const;
    const progress = progressOf(...vowels.map((id) => masteredItem(id, { dueDate: TODAY })));
    const played = playSession(
      ctx,
      start(progress, { kind: 'extra', sessions: [sessionRecord()] }),
    );
    expect(played.tasks.length).toBeLessThan(PARAMS.session.length.normal);
    const ending = played.tasks.at(-1);
    expect(ending?.source).toBe('ending');
    expect(ending === undefined ? [] : options(ending)).toHaveLength(2);
    expect(played.end).toBe('complete');
  });
});

describe('nextTask: first words (G7) and the checkpoint (G6)', () => {
  const firstWords = (played: { tasks: Task[] }) =>
    played.tasks.filter((t) => t.source === 'firstWord').map((t) => t.target);

  it('introduces first words after a good start', () => {
    expect(firstWords(playSession(ctx, start(progressOf(...LEARNED))))).not.toEqual([]);
  });

  it('introduces no first word after a weak start (G6)', () => {
    const due = LEARNED.map((p) => ({ ...p, dueDate: TODAY }));
    const played = playSession(
      ctx,
      start(progressOf(...due)),
      grading((task) => (task.index < 5 ? 'secondTry' : 'correct')),
    );
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'weakDay' });
    expect(firstWords(played)).toEqual([]);
  });

  it('introduces no first word while the brake holds (G6)', () => {
    const shaky = L_FAMILY.map((id) => passingItem(id, { box: 0, dueDate: TOMORROW }));
    const progress = progressOf(...LEARNED, ...shaky);
    const played = playSession(ctx, start(progress));
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'brake' });
    expect(firstWords(played)).toEqual([]);
  });
});

describe('nextTask: time (G25)', () => {
  const limit = PARAMS.session.timeLimitMs.normal;

  it('ends with timeLimit when the active time reaches the limit', () => {
    const next = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: limit });
    expect(next).toMatchObject({ kind: 'end', reason: 'timeLimit' });
  });

  it('plans the ending task 45 s before the limit, then completes', () => {
    const next = nextTask(ctx, start(progressOf(...LEARNED)), { activeMs: limit - 45_000 });
    if (next.kind !== 'task') throw new Error('no task');
    expect(next.task.source).toBe('ending');
    expect(options(next.task)).toHaveLength(2);
    const answered = answerTask(ctx, next.state, {
      taskId: next.task.id,
      answer: 'correct',
      attempts: [],
      at: 0,
    });
    expect(nextTask(ctx, answered.state, { activeMs: limit - 40_000 })).toMatchObject({
      kind: 'end',
      reason: 'complete',
    });
  });

  it('makes the last slot the ending task', () => {
    const played = playSession(ctx, start(progressOf(...LEARNED)), allCorrect, 1000);
    expect(played.tasks).toHaveLength(PARAMS.session.length.normal);
    expect(played.tasks.at(-1)?.source).toBe('ending');
    expect(played.end).toBe('complete');
  });
});

describe('nextTask: extra session (G16, scenario d)', () => {
  it('reviews only: no new material, no first words, no box moves for items answered today', () => {
    const progress = progressOf(
      ...['letter:a', 'letter:o', 'letter:u', 'letter:i'].map((id) =>
        item(id as ItemId, { introducedAt: EARLIER }),
      ),
    );
    const regular = playSession(ctx, start(progress));
    const record = sessionRecordOf(regular.state, 1);
    const extra = playSession(
      ctx,
      start(regular.state.progress, { id: 's2', kind: 'extra', sessions: [record] }),
    );
    expect(extra.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'extraSession' });
    expect(extra.tasks.filter((t) => t.source === 'new' || t.source === 'firstWord')).toEqual([]);
    const boxes = (s: SessionState) =>
      Object.values(s.progress).map((p) => `${p?.id ?? ''}:${p?.box ?? ''}`);
    expect(boxes(extra.state)).toEqual(boxes(regular.state));
    expect(extra.tasks.length).toBeGreaterThan(0);
  });
});

describe('nextTask: known letters (Z4, scenario c)', () => {
  it('starts step M with its syllables only when the parent marked the vowels and M as known', () => {
    const known = [...VOWEL_IDS, 'letter:m' as const].map((id) =>
      item(id, { box: 3, introducedBy: 'parent', introducedAt: TODAY }),
    );
    const played = playSession(ctx, start(progressOf(...known)));
    expect(played.state.checkpoint?.decision).toEqual({
      kind: 'newStep',
      step: 'step:m',
      items: ['syl:ma', 'syl:mo', 'syl:mu'],
    });
    expect(played.tasks.some((t) => t.exercise === 'E1_INTRO_LETTER')).toBe(false);
    expect(played.tasks.filter((t) => t.introduces !== null).map((t) => t.exercise)).toContain(
      'E4_BLEND',
    );
  });
});

describe('nextTask: missing recordings (G9, M4, scenario b)', () => {
  it('refuses new syllables without their recordings and still plays a full review session', () => {
    const audioCtx = ctxOf(recordedOnlyPhonemes);
    const known = VOWEL_IDS.map((id) => item(id, { box: 3, introducedBy: 'parent' }));
    const played = playSession(
      audioCtx,
      deepFreeze(startSession(audioCtx, startInput({ progress: progressOf(...known) }))),
    );
    expect(played.state.checkpoint?.decision).toEqual({ kind: 'none', reason: 'missingAudio' });
    expect(played.end).toBe('complete');
    expect(played.tasks.length).toBeGreaterThanOrEqual(PARAMS.session.length.normal - 2);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/session.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/session.test.ts` with `Error: Cannot find module '../../src/engine/session' imported from …/tests/engine/session.test.ts`.

- [ ] **Step 3: Implement**

Create `src/engine/session.ts`:

```ts
import { makeBlock } from './block';
import {
  blockTask,
  confusedCandidates,
  consolidateCandidates,
  dueCandidates,
  e0Candidates,
  fillCandidates,
  firstWordCandidates,
  requeueCandidates,
} from './candidates';
import { makePlanner, planEasy, planEnding, planWarmup, tryCandidates } from './planner';
import type { Planner } from './planner';
import { decideNewMaterial } from './program';
import { createRng } from './rng';
import { sessionAccuracy } from './stats';
import type {
  EngineContext,
  NextTaskResult,
  SessionClock,
  SessionEndReason,
  SessionState,
  Task,
} from './types';

export { answerTask, sessionRecordOf } from './sessionAnswer';
export { canResume, sessionForToday, startSession } from './sessionStart';
export type { TodaySession } from './sessionStart';

/**
 * The checkpoint (G6, §6.4-6.5): decides about new material from this session's answers so far.
 * A start plans the block. The first checkpoint is kept; a late start (a re-check after a
 * gate-only refusal) replaces it with its own decision and task index.
 */
function runCheckpoint(pl: Planner): void {
  const { ctx, state } = pl;
  const { answers, correct } = sessionAccuracy(state);
  const result = decideNewMaterial({
    index: ctx.index,
    params: ctx.params,
    audio: ctx.audio,
    kind: state.kind,
    length: state.length,
    today: state.date,
    progress: state.progress,
    todaySessions: state.sessions.filter((s) => s.date === state.date),
    answers,
    correct,
    slotsLeft: ctx.params.session.length[state.length] - pl.i,
    atTaskIndex: pl.i,
  });
  const decision = result.decision;
  if (decision.kind === 'none') {
    pl.state = {
      ...state,
      checkpoint: state.checkpoint ?? result,
      lateStartPending: decision.reason === 'gate' && ctx.params.unlock.lateStart,
    };
    return;
  }
  pl.state = {
    ...state,
    checkpoint: result,
    block: makeBlock(ctx.index, ctx.params, decision, state.length),
    lateStartPending: false,
  };
}

/**
 * Main planning (§11.3 step 9): up to weakDay.reviewsBeforeCheckpoint tasks from due reviews and
 * consolidation, then the checkpoint (and late-start re-checks while enough slots are left);
 * then a block task, unless maxNewInRow block tasks just ran; otherwise the first buildable of
 * requeue, E0 (spaced by minGap), due reviews, consolidation, first words, confusions, fill and
 * E0 as a last resort; finally a block task even after maxNewInRow in a row.
 */
function planMain(pl: Planner): Task | null {
  const { params } = pl.ctx;
  const state = pl.state;
  if (state.checkpoint === null) {
    const beforeCheckpoint = state.tasks.filter(({ task }) => task.source !== 'warmup').length;
    if (beforeCheckpoint < params.weakDay.reviewsBeforeCheckpoint) {
      const task = tryCandidates(pl, [...dueCandidates(pl), ...consolidateCandidates(pl)]);
      if (task !== null) return task;
    }
    runCheckpoint(pl);
  } else if (state.lateStartPending) {
    const slotsLeft = params.session.length[state.length] - pl.i;
    if (slotsLeft >= params.unlock.lateStartMinSlots[state.length]) runCheckpoint(pl);
    else pl.state = { ...state, lateStartPending: false };
  }
  const fromBlock = blockTask(pl, false);
  if (fromBlock !== null) return fromBlock;
  const lastE0 = pl.state.tasks.findLast(({ task }) => task.exercise === 'E0_FIRST_SOUND_PIC');
  const e0Spaced = lastE0 === undefined || pl.i - lastE0.task.index - 1 >= params.session.minGap;
  const e0 = e0Candidates(pl);
  const other = tryCandidates(pl, [
    ...requeueCandidates(pl),
    ...(e0Spaced ? e0 : []),
    ...dueCandidates(pl),
    ...consolidateCandidates(pl),
    ...firstWordCandidates(pl),
    ...confusedCandidates(pl),
    ...fillCandidates(pl),
    ...(e0Spaced ? [] : e0),
  ]);
  return other ?? blockTask(pl, true);
}

/**
 * The next task, or the end of the session (§11.3). Idempotent: an ended session returns its end
 * again and a pending task (no result yet) is returned again without advancing the RNG. The
 * returned state must be persisted (it holds the pending task and the RNG state). When nothing
 * else can be planned, the ending task comes next (SPEC §5.1 pt 5); `noMaterial` means that not
 * even the ending task could be built.
 */
export function nextTask(
  ctx: EngineContext,
  state: SessionState,
  clock: SessionClock,
): NextTaskResult {
  if (state.end !== null) return { state, kind: 'end', reason: state.end.reason };
  const last = state.tasks.at(-1);
  if (last !== undefined && last.result === null) return { state, kind: 'task', task: last.task };
  const { session } = ctx.params;
  const i = state.tasks.length;
  const length = session.length[state.length];
  const limit = session.timeLimitMs[state.length];
  const end = (s: SessionState, reason: SessionEndReason): NextTaskResult => ({
    state: { ...s, end: { reason } },
    kind: 'end',
    reason,
  });
  if (i >= length || last?.task.source === 'ending') return end(state, 'complete');
  if (clock.activeMs >= limit) return end(state, 'timeLimit');
  const pl = makePlanner(ctx, state, createRng(state.rngState));
  let task: Task | null = null;
  if (i === length - 1 || clock.activeMs >= limit - session.endingLeadMs) {
    task = planEnding(pl);
    if (task === null) return end(pl.state, i === 0 ? 'needsParent' : 'complete');
  } else {
    if (pl.state.forceEasy) task = planEasy(pl, 'easy');
    const warmups = pl.state.tasks.filter((e) => e.task.source === 'warmup').length;
    if (task === null && warmups < pl.state.warmupTarget && pl.state.checkpoint === null) {
      task = planWarmup(pl);
      // nothing qualifies: the warm-up ends early (G8)
      if (task === null) pl.state = { ...pl.state, warmupTarget: warmups };
    }
    task ??= planMain(pl);
    // the material ran out: the session still ends with an easy task when one can be built
    if (task === null && i > 0) task = planEnding(pl);
  }
  if (task === null) return end(pl.state, i === 0 ? 'needsParent' : 'noMaterial');
  return {
    state: {
      ...pl.state,
      rngState: pl.rng.state(),
      forceEasy: task.source === 'easy' ? false : pl.state.forceEasy,
      tasks: [...pl.state.tasks, { task, result: null }],
    },
    kind: 'task',
    task,
  };
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/session.test.ts`

Expected: PASS, with `Test Files  1 passed (1)` and `Tests  27 passed (27)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add src/engine/session.ts tests/engine/drive.ts tests/engine/session.test.ts
git commit -m "feat(engine): add the session state machine"
```


### Task 25: Task invariants and the session property test (13.4, §4, §5.1, G13, G15, G16)

**Files:**
- Create: `tests/engine/invariants.ts`
- Test: `tests/engine/invariants.test.ts`
- Test: `tests/engine/sessionProperty.test.ts`

`tests/engine/invariants.ts` checks one planned task independently of the planner: every
displayed text decodable with the introduced letters (13.4, with Part A's `decodingViolations`,
G1/G2), appearances and spacing (G15; the ending task may be one appearance over the cap with 1
task between, decision 37), at most one new option (§4), no duplicate options, the correct option
present, one correct position in at most `session.maxSamePositionInRow` tasks in a row (G13,
decision 33), no task after the ending task and easy tasks easy (SPEC §5.1), no new material in an
extra session (G16, D5: no new item, no first word, no unseen phoneme), distinct E7 pictures and
stems, and an E6 solution that rebuilds the word. The property test plays 200 random progress
states x 5 seeds x both lengths to the end, about a fifth of them as extra sessions, and expects no
violation. At the end of each session it also asks `planEnding` whether an ending task could have
been built; a session that ends without one when it could is a violation (SPEC §5.1 pt 5).

- [ ] **Step 1: Write the failing test**

Create `tests/engine/invariants.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { E2Task, ItemId, Task } from '../../src/engine/types';
import { INDEX, PARAMS, e2Task } from './fixtures';
import type { InvariantContext } from './invariants';
import { taskInvariantViolations } from './invariants';

function context(overrides: Partial<InvariantContext> = {}): InvariantContext {
  return {
    index: INDEX,
    params: PARAMS,
    knownGlyphs: new Set(['A', 'O', 'U']),
    previous: [],
    newToday: new Set<ItemId>(),
    kind: 'regular',
    ...overrides,
  };
}

const at = (index: number, overrides: Partial<E2Task> = {}): Task =>
  e2Task({ id: `s1#${index}`, index, ...overrides });

describe('taskInvariantViolations', () => {
  it('accepts a valid task', () => {
    expect(taskInvariantViolations(e2Task(), context())).toEqual([]);
  });

  it('reports a displayed letter the child does not know (13.4)', () => {
    const task = e2Task({ display: ['A', 'M'] });
    expect(taskInvariantViolations(task, context())).toEqual([
      '13.4 s1#0 E2_FIND_LETTER letter:a: "M" grapheme M is not known yet',
    ]);
  });

  it('reports the same target too soon and too often (G15)', () => {
    const previous = [at(0), at(3, { correctIndex: 1 }), at(6)];
    const violations = taskInvariantViolations(at(7, { correctIndex: 1 }), context({ previous }));
    expect(violations).toEqual([
      'appearances s1#7 E2_FIND_LETTER letter:a: 4 > 3',
      'spacing s1#7 E2_FIND_LETTER letter:a',
    ]);
    // the ending task may be one appearance over the cap, with 1 task between (decision 37)
    expect(taskInvariantViolations(at(8, { source: 'ending' }), context({ previous }))).toEqual([]);
    expect(taskInvariantViolations(at(7, { source: 'ending' }), context({ previous }))).toEqual([
      'spacing s1#7 E2_FIND_LETTER letter:a',
    ]);
  });

  it('reports two new options, a third correct answer at one position and a hard easy task', () => {
    const task = at(2, { source: 'warmup' });
    const violations = taskInvariantViolations(
      task,
      context({
        previous: [at(0, { target: 'letter:u' }), at(1, { target: 'letter:o' })],
        newToday: new Set(['letter:a', 'letter:o']),
      }),
    );
    expect(violations).toEqual([
      'two new options s1#2 E2_FIND_LETTER letter:a: letter:a,letter:o',
      'same correct position s1#2 E2_FIND_LETTER letter:a: 3 in a row',
      'easy task with a new option s1#2 E2_FIND_LETTER letter:a',
    ]);
  });

  it('reports a task after the ending task and new material in an extra session', () => {
    const task = at(3, { introduces: 'letter:a', source: 'new' });
    const previous = [at(0, { target: 'letter:u', source: 'ending', correctIndex: 1 })];
    expect(taskInvariantViolations(task, context({ previous, kind: 'extra' }))).toEqual([
      'task after the ending task s1#3 E2_FIND_LETTER letter:a',
      'new material in an extra session s1#3 E2_FIND_LETTER letter:a',
    ]);
  });
});
```

Create `tests/engine/sessionProperty.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/engine/dates';
import { makePlanner, planEnding } from '../../src/engine/planner';
import { availableWords } from '../../src/engine/program';
import { createRng } from '../../src/engine/rng';
import { answerTask, nextTask, startSession } from '../../src/engine/session';
import type {
  AttemptLog,
  Box,
  ItemId,
  ItemProgress,
  ProgressMap,
  Rng,
  SessionKind,
  SessionLength,
  Task,
  TaskGrade,
} from '../../src/engine/types';
import {
  CONTENT,
  EARLIER,
  INDEX,
  PARAMS,
  TODAY,
  YESTERDAY,
  attempt,
  ctxOf,
  item,
  recentOf,
} from './fixtures';
import { glyphsOf, newTodayOf, taskInvariantViolations } from './invariants';

const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];
const GRADES: readonly TaskGrade[] = [
  'correct',
  'correct',
  'correct',
  'hinted',
  'secondTry',
  'wrong',
];

function randomRecord(id: ItemId, rng: Rng): ItemProgress {
  const answers = rng.int(6);
  const pattern = Array.from({ length: answers }, () => (rng.next() < 0.8 ? '1' : '0')).join('');
  const parent = id.startsWith('letter:') && rng.next() < 0.1;
  return item(id, {
    box: BOXES[rng.int(BOXES.length)] ?? 0,
    dueDate: addDays(TODAY, rng.int(7) - 3),
    introducedAt: !parent && rng.next() < 0.15 ? TODAY : EARLIER,
    introducedBy: parent ? 'parent' : 'engine',
    correctDays: [EARLIER, YESTERDAY].filter(() => rng.next() < 0.6),
    recent: recentOf(pattern),
    gradedCount: answers,
  });
}

/** Follows the program: the first k steps (the last one maybe partly), some words, some phonemes. */
function randomProgress(rng: Rng): ProgressMap {
  const records: Partial<Record<ItemId, ItemProgress>> = {};
  const steps = CONTENT.steps.slice(0, rng.int(CONTENT.steps.length + 1));
  steps.forEach((step, n) => {
    const count =
      n === steps.length - 1 ? rng.int(step.syllables.length + 1) : step.syllables.length;
    const ids: ItemId[] = [...(step.letter === null ? [] : [step.letter])];
    ids.push(...step.syllables.slice(0, count));
    for (const id of ids) records[id] = randomRecord(id, rng);
  });
  for (const word of availableWords(INDEX, records, TODAY, PARAMS)) {
    if (rng.next() < 0.4) records[word] = randomRecord(word, rng);
  }
  for (const phoneme of CONTENT.phonemes) {
    if (rng.next() < 0.5) records[phoneme.id] = randomRecord(phoneme.id, rng);
  }
  return records;
}

/** A few wrong answers between introduced items of the same kind (confusions). */
function randomConfusions(progress: ProgressMap, rng: Rng): AttemptLog[] {
  const records = Object.values(progress).filter(
    (p): p is ItemProgress => p !== undefined && (p.kind === 'letter' || p.kind === 'syllable'),
  );
  const out: AttemptLog[] = [];
  if (records.length < 2) return out;
  for (let n = rng.int(4); n > 0; n--) {
    const a = records[rng.int(records.length)];
    const b = records[rng.int(records.length)];
    if (a === undefined || b === undefined || a.kind !== b.kind || a.id === b.id) continue;
    out.push(attempt({ target: a.id, chosen: b.id, correct: false, date: YESTERDAY }));
  }
  return out;
}

function violationsOfRun(stateSeed: number, sessionSeed: number, length: SessionLength): string[] {
  const rng = createRng(stateSeed);
  const progress = randomProgress(rng);
  const ctx = ctxOf();
  const kind: SessionKind = rng.next() < 0.2 ? 'extra' : 'regular';
  let state = startSession(ctx, {
    id: `p${stateSeed}`,
    kind,
    today: TODAY,
    now: 0,
    seed: sessionSeed,
    length,
    progress,
    attempts: randomConfusions(progress, rng),
    sessions: [],
  });
  const planned: Task[] = [];
  const out: string[] = [];
  for (let guard = 0; guard < 100; guard++) {
    const next = nextTask(ctx, state, { activeMs: planned.length * 25_000 });
    state = next.state;
    if (next.kind === 'end') {
      // SPEC §5.1: a session without its ending task could not have built one (decision 37)
      const last = planned.at(-1);
      const pl = makePlanner(ctx, state, createRng(state.rngState));
      if (last !== undefined && last.source !== 'ending' && planEnding(pl) !== null) {
        out.push(`state ${stateSeed} seed ${sessionSeed}: ${next.reason} without the ending task`);
      }
      return out;
    }
    const task = next.task;
    const violations = taskInvariantViolations(task, {
      index: INDEX,
      params: PARAMS,
      knownGlyphs: glyphsOf(INDEX, state.progress),
      previous: planned,
      newToday: newTodayOf(state.progress, TODAY),
      kind,
    });
    out.push(...violations.map((v) => `state ${stateSeed} seed ${sessionSeed}: ${v}`));
    planned.push(task);
    const grade = task.graded ? (GRADES[rng.int(GRADES.length)] ?? 'correct') : 'ungraded';
    state = answerTask(ctx, state, { taskId: task.id, answer: grade, attempts: [], at: 0 }).state;
  }
  return [...out, `state ${stateSeed} seed ${sessionSeed}: the session did not end`];
}

describe('session property: every planned task is valid (13.4, §4, §5.1, G13, G15, G16)', () => {
  for (const length of ['normal', 'short'] as const) {
    it(`holds for 200 random progress states x 5 seeds (${length})`, () => {
      const violations: string[] = [];
      for (let stateSeed = 1; stateSeed <= 200; stateSeed++) {
        for (let seed = 1; seed <= 5; seed++) {
          violations.push(...violationsOfRun(stateSeed, seed, length));
        }
      }
      expect(violations.slice(0, 10)).toEqual([]);
    }, 60_000);
  }
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run tests/engine/invariants.test.ts tests/engine/sessionProperty.test.ts`

Expected: FAIL. Vitest reports `FAIL  tests/engine/invariants.test.ts` with `Error: Cannot find module './invariants' imported from …/tests/engine/invariants.test.ts`.

- [ ] **Step 3: Implement**

Create `tests/engine/invariants.ts`:

```ts
/**
 * Invariants of one planned task (13.4, G1/G2, G13, G15, G16, §4, §5.1), checked by the session
 * property test. Independent of the planner: it only reads the task, the tasks before it, the
 * session kind and what the child knows.
 */
import { decodingViolations } from '../../src/content/graphemes';
import { isWordId } from '../../src/engine/ids';
import type {
  ContentIndex,
  EngineParams,
  ItemId,
  LocalDate,
  ProgressMap,
  SessionKind,
  Task,
} from '../../src/engine/types';

export interface InvariantContext {
  index: ContentIndex;
  params: EngineParams;
  /** Glyphs of the letters introduced before the task (the E1 glyph is added here). */
  knownGlyphs: ReadonlySet<string>;
  /** Tasks planned earlier in the same session, in order. */
  previous: readonly Task[];
  /** Items the engine introduced today before this task. */
  newToday: ReadonlySet<ItemId>;
  /** An extra session only reviews (G16, D5). */
  kind: SessionKind;
}

/** Items the child chooses from: choice options and E4 question options. */
export function optionItems(task: Task): ItemId[] {
  if ('options' in task) return task.options.map((o) => o.item);
  if (task.exercise === 'E4_BLEND' && task.question !== null) {
    return task.question.options.map((o) => o.item);
  }
  return [];
}

/** Correct position of a choice task or E4 question; null for E1, E6 and demo-only E4. */
export function correctPosition(task: Task): number | null {
  if ('correctIndex' in task) return task.correctIndex;
  if (task.exercise === 'E4_BLEND' && task.question !== null) return task.question.correctIndex;
  return null;
}

/** Glyphs of the introduced letters. */
export function glyphsOf(index: ContentIndex, progress: ProgressMap): Set<string> {
  return new Set(
    index.content.letters.filter((l) => progress[l.id] !== undefined).map((l) => l.glyph),
  );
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
  if (task.exercise === 'E1_INTRO_LETTER') glyphs.add(task.glyph);
  for (const text of task.display) {
    for (const v of decodingViolations(text, glyphs)) out.push(`13.4 ${at}: "${text}" ${v}`);
  }
  // G15: appearances and spacing; the ending task may be one appearance over the cap and needs
  // only 1 task between (decision 37)
  const ending = task.source === 'ending';
  const same = ctx.previous.filter((t) => t.target === task.target);
  const isNew = ctx.newToday.has(task.target) || task.introduces !== null;
  const max = (isNew ? s.maxAppearancesNew : s.maxAppearances) + (ending ? 1 : 0);
  if (same.length + 1 > max) out.push(`appearances ${at}: ${same.length + 1} > ${max}`);
  const last = same.at(-1);
  const gap = ending ? 1 : s.minGap;
  if (last !== undefined && task.index - last.index - 1 < gap) out.push(`spacing ${at}`);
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
  if (
    ctx.kind === 'extra' &&
    (task.introduces !== null || task.source === 'new' || task.source === 'firstWord')
  ) {
    out.push(`new material in an extra session ${at}`);
  }
  // SPEC §5.1: warm-up, easy and ending tasks are easy
  if (EASY.has(task.source)) {
    if (options.length > ctx.params.options.easy) out.push(`easy task with options ${at}`);
    if (options.some((o) => o !== task.target && ctx.newToday.has(o))) {
      out.push(`easy task with a new option ${at}`);
    }
  }
  // G13: E7 pictures and stems differ
  if (task.exercise === 'E7_READ_MATCH') {
    const words = task.options.map((o) =>
      isWordId(o.item) ? ctx.index.words.get(o.item) : undefined,
    );
    if (new Set(words.map((w) => w?.image)).size !== words.length) out.push(`E7 images ${at}`);
    if (new Set(words.map((w) => w?.stem)).size !== words.length) out.push(`E7 stems ${at}`);
  }
  // E6: the solution rebuilds the word
  if (task.exercise === 'E6_BUILD_WORD') {
    const word = isWordId(task.target) ? ctx.index.words.get(task.target) : undefined;
    const built = task.solution.map((i) => task.tiles[i]?.text ?? '?').join('');
    if (word === undefined || built !== word.text) out.push(`E6 solution ${at}: ${built}`);
  }
  return out;
}
```

- [ ] **Step 4: Run the test again**

Run: `npx vitest run tests/engine/invariants.test.ts tests/engine/sessionProperty.test.ts`

Expected: PASS, with `Test Files  2 passed (2)` and `Tests  7 passed (7)`.

- [ ] **Step 5: Run the full gate**

Run: `npm run lint && npm run typecheck && npm test`

Expected: ESLint prints no problem, Prettier ends with `All matched files use Prettier code style!`, `tsc -b` prints nothing, and Vitest reports every test file passed (no `FAIL`).

- [ ] **Step 6: Commit**

```bash
git add tests/engine/invariants.ts tests/engine/invariants.test.ts tests/engine/sessionProperty.test.ts
git commit -m "test(engine): check task invariants on random sessions"
```

---

## Part C – Storage, 30-day simulation, docs (Tasks 26–35)

Part C does four things:
- keeps the child's progress in IndexedDB: schema version 1, migrations, reopen-and-retry, recordings as `ArrayBuffer` + `mimeType`;
- shows the database status in the temporary parent panel, checked by e2e in Chromium and WebKit;
- proves the UWAGI 30-day criterion and SPEC 13.4 with a seeded simulation and a property-based test on the real curriculum and engine;
- writes the rules into `CLAUDE.md` and the simulation into `README.md`.

**Storage design** (R2, adapted to R3's types; decisions 17–22 at the top):
- `src/storage` is the only code that touches IndexedDB. It has a typed `idb` schema (the frozen `AppDbV1`), ordered migration steps that run inside the upgrade transaction and write `meta` last, and a `Repository` with one promise queue, one transaction per call, reopen once and retry once on a lost connection, and a status for the panel.
- Version 1 has 7 stores: `progress` (key `id`), `attempts` (key `['sessionId', 'taskIndex', 'attemptNo']`; indexes `byDate`, `bySession`), `sessions` (key `id`; index `byDate`), `settings` (fixed key), `recordings` (key = audio key), `meta` (fixed key) and `sessionState` (key `'current'`). Nothing auto-increments, so a retried `put` overwrites instead of duplicating.
- Released migration steps are never edited. A new version is a new step, a full frozen `AppDbV<N>` type and a test from the previous version. `SCHEMA_VERSION` is the number of steps.
- Lost connection (`InvalidStateError`, `UnknownError`): close, reopen once and retry the operation once. `QuotaExceededError` is never retried. `versionchange` from a newer tab closes the connection and sets the status `outdated`; an upgrade blocked by an older window shows `blocked`; `VersionError` (this build is older than the database) is `outdated`.
- The pure engine gets a `StoredSnapshot` and returns changes; `commit(changeset)` writes progress, attempts, the session record, settings and the running session in one transaction.

**What the simulation relies on in Part B's engine** (a violation is reported when one fails):
- `answerTask(...).changed` holds every progress record the answer created or changed; the simulation compares the stored progress with `state.progress` every day.
- `boxChanged` events concern the task's target; `task.display` lists every string on screen; new-material tasks have `source: 'new'`.
- `SessionRecord.checkpoint.decision` records the new-material decision.
- `sessionForToday` returns `'regular'` on a new day and `'doneForToday'` after a finished regular session.

**Imports from Parts A and B:** content types, `indexContent`, `itemKindOf`, `decodingViolations` and `curriculum` (Part A); engine types, `DEFAULT_ENGINE_PARAMS`, `createRng`, `addDays`, `daysBetween`, `newProgress`, `applyKnownLetters`, and `startSession`, `nextTask`, `answerTask`, `sessionRecordOf`, `sessionForToday` from `src/engine/session.ts` (Part B). Part C installs nothing: Task 1 already pinned `idb`, `fake-indexeddb` and `fast-check`.

### Task 26: Storage record types and helpers

**Files:**
- Create: `src/storage/types.ts`
- Create: `tests/storage/fixtures.ts`
- Test: `tests/storage/types.test.ts`

- [ ] **Step 1: Write the fixtures and the failing test**

Create `tests/storage/fixtures.ts`:

```ts
import type { Box, ItemId, LocalDate } from '../../src/content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../../src/engine/types';
import type { RecordingRecord, Settings } from '../../src/storage/types';

/** Fixed clock for every storage test: 2026-12-10 08:00 UTC. */
export const NOW = Date.UTC(2026, 11, 10, 8, 0, 0);
export const DAY_MS = 86_400_000;

export function progressRecord(id: ItemId, box: Box = 1): ItemProgress {
  return {
    id,
    kind: id.startsWith('syl:') ? 'syllable' : 'letter',
    box,
    dueDate: '2026-12-11',
    introducedAt: '2026-12-01',
    introducedBy: 'engine',
    correctDays: ['2026-12-01', '2026-12-03'],
    recent: [
      { date: '2026-12-01', correct: true },
      { date: '2026-12-03', correct: false },
    ],
    gradedCount: 2,
    day: { date: '2026-12-03', startBox: 1, graded: 1, rose: false, dropped: false },
    masteredAt: null,
  };
}

export function attemptRecord(
  date: LocalDate,
  sessionId: string,
  taskIndex: number,
  attemptNo: 1 | 2 = 1,
): AttemptLog {
  return {
    at: Date.parse(`${date}T08:00:00Z`) + taskIndex * 25_000,
    date,
    sessionId,
    taskIndex,
    exercise: 'E2_FIND_LETTER',
    target: 'letter:m',
    expected: null,
    chosen: attemptNo === 1 ? 'letter:a' : 'letter:m',
    options: ['letter:m', 'letter:a'],
    correct: attemptNo === 2,
    attemptNo,
    hintUsed: false,
    responseMs: 1800,
    scheduled: true,
  };
}

export function sessionRecord(id: string, date: LocalDate): SessionRecord {
  return {
    id,
    date,
    kind: 'regular',
    length: 'normal',
    startedAt: Date.parse(`${date}T08:00:00Z`),
    endedAt: null,
    endReason: null,
    tasks: 3,
    graded: 2,
    correct: 1,
    newStep: 'step:m',
    continuedStep: null,
    introduced: ['letter:m'],
    e0: { total: 1, correct: 1 },
    checkpoint: null,
    mastered: [],
  };
}

/** A running session as the engine keeps it (plain JSON, R3 SessionState). */
export function sessionStateRecord(id: string, date: LocalDate): SessionState {
  return {
    version: 1,
    id,
    kind: 'regular',
    date,
    length: 'normal',
    startedAt: Date.parse(`${date}T08:00:00Z`),
    rngState: 123456789,
    progress: { 'letter:m': progressRecord('letter:m') },
    attempts: [attemptRecord(date, id, 0)],
    sessions: [],
    scheduledAtStart: ['letter:m'],
    tasks: [],
    errors: { 'letter:m': 1 },
    removed: [],
    requeue: [],
    masteredInSession: [],
    forceEasy: false,
    warmupTarget: 3,
    checkpoint: null,
    block: null,
    lateStartPending: false,
    end: null,
  };
}

export const settingsRecord: Settings = {
  sessionLength: 'short',
  knownLetters: ['letter:a'],
  extraSessionDate: '2026-12-10',
  childName: '',
  showMap: false,
  volume: 0.5,
};

export function recordingRecord(bytes: number[]): RecordingRecord {
  return {
    key: 'ph:m',
    bytes: new Uint8Array(bytes).buffer,
    mimeType: 'audio/mp4',
    durationMs: 900,
    recordedAt: NOW,
  };
}

/** Bytes of a stored ArrayBuffer as numbers (realm-safe: no instanceof). */
export function bytesOf(buffer: ArrayBuffer | undefined): number[] {
  return Array.from(new Uint8Array(buffer ?? new ArrayBuffer(0)));
}
```

Create `tests/storage/types.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  compareAttempts,
  DEFAULT_SETTINGS,
  errorName,
  isArrayBuffer,
  normalizeSettings,
  progressMapOf,
} from '../../src/storage/types';
import { attemptRecord, progressRecord } from './fixtures';

describe('storage types', () => {
  it("fills settings fields missing from an older record with today's defaults", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ sessionLength: 'short', volume: 0.5 })).toEqual({
      ...DEFAULT_SETTINGS,
      sessionLength: 'short',
      volume: 0.5,
    });
  });

  it('recognises an ArrayBuffer without instanceof; a Blob or a view is not one', () => {
    expect(isArrayBuffer(new ArrayBuffer(2))).toBe(true);
    expect(isArrayBuffer(new Uint8Array(2))).toBe(false);
    expect(isArrayBuffer(new Blob(['ab']))).toBe(false);
    expect(isArrayBuffer({ byteLength: 2 })).toBe(false);
  });

  it('names errors by their name property', () => {
    expect(errorName(new DOMException('full', 'QuotaExceededError'))).toBe('QuotaExceededError');
    expect(errorName(new TypeError('x'))).toBe('TypeError');
    expect(errorName('a string')).toBe('Error');
  });

  it('orders attempts like the byDate index: date, session, task, attempt', () => {
    const attempts = [
      attemptRecord('2026-12-10', '2026-12-10#1', 2, 2),
      attemptRecord('2026-12-09', '2026-12-09#2', 0),
      attemptRecord('2026-12-10', '2026-12-10#1', 2, 1),
      attemptRecord('2026-12-09', '2026-12-09#1', 5),
    ];
    expect(
      [...attempts].sort(compareAttempts).map((a) => [a.sessionId, a.taskIndex, a.attemptNo]),
    ).toEqual([
      ['2026-12-09#1', 5, 1],
      ['2026-12-09#2', 0, 1],
      ['2026-12-10#1', 2, 1],
      ['2026-12-10#1', 2, 2],
    ]);
  });

  it('turns the stored progress list into the engine progress map', () => {
    const m = progressRecord('letter:m');
    const ma = progressRecord('syl:ma', 0);
    expect(progressMapOf([m, ma])).toEqual({ 'letter:m': m, 'syl:ma': ma });
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/storage/types.test.ts`

Expected: FAIL with:
- `Error: Cannot find module '../../src/storage/types' imported from …/tests/storage/types.test.ts`
- `Test Files  1 failed (1)`
- `Tests  no tests`

- [ ] **Step 3: Write `src/storage/types.ts`**

```ts
import type { AudioKey, EpochMs, ItemId, LocalDate } from '../content/types';
import type {
  AttemptLog,
  EngineSettings,
  ItemProgress,
  ProgressMap,
  SessionRecord,
  SessionState,
} from '../engine/types';

/** The stored settings record: the engine's part plus app-only fields. No letterCase (D4). */
export interface Settings extends EngineSettings {
  /** Kept only in this device's IndexedDB (G30): never in the repository, in logs or in URLs. */
  childName: string;
  showMap: boolean;
  /** Voice volume, 0..1. */
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sessionLength: 'normal',
  knownLetters: [],
  extraSessionDate: null,
  childName: '',
  showMap: true,
  volume: 1,
};

/**
 * The stored record with today's defaults filled in, so a new optional settings field needs no
 * migration step (the settings record is the only one normalised on read).
 */
export function normalizeSettings(stored: Partial<Settings> | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...stored };
}

/** Content audio keys plus parent-only slots such as `rec:child_name` (G30). */
export type RecordingKey = AudioKey | `rec:${string}`;

/** A parent recording. Never a Blob: WebKit loses Blobs in IndexedDB (WebKit 235687, G16). */
export interface RecordingRecord {
  key: RecordingKey;
  bytes: ArrayBuffer;
  /** From MediaRecorder.mimeType or blob.type; never assumed. */
  mimeType: string;
  durationMs: number;
  recordedAt: EpochMs;
}

/** Written last by every upgrade: equals the database version once an upgrade has finished. */
export interface MetaRecord {
  schemaVersion: number;
  createdAt: EpochMs;
  migratedAt: EpochMs;
}

/** What the engine produced for one step of the app; written in ONE transaction. */
export interface Changeset {
  progress?: readonly ItemProgress[];
  attempts?: readonly AttemptLog[];
  session?: SessionRecord;
  settings?: Settings;
  /** The running session, for resume after a reload (R3 SessionState); null deletes it. */
  sessionState?: SessionState | null;
}

/** What the engine needs to plan or resume a session, read in one transaction. */
export interface StoredSnapshot {
  /** Every introduced item, ordered by id. */
  progress: ItemProgress[];
  /** Attempts with date >= `from`, ordered by date, sessionId, taskIndex, attemptNo. */
  attempts: AttemptLog[];
  /** Every session (small: one or two a day), ordered by id. */
  sessions: SessionRecord[];
  settings: Settings;
  sessionState: SessionState | null;
}

export type DbStatus =
  | { kind: 'opening' }
  | { kind: 'open'; version: number }
  /** An older window of the app keeps the upgrade waiting. */
  | { kind: 'blocked' }
  /** A newer version of the app took over the database: reload at the next safe point. */
  | { kind: 'outdated' }
  /** `error` is the error's name, e.g. QuotaExceededError, StorageIncompleteError. */
  | { kind: 'unavailable'; error: string };

/** For React's useSyncExternalStore. Arrow-typed members, so they can be passed unbound. */
export interface DbStatusSource {
  /** Returns the same object until the status changes. */
  readonly getStatus: () => DbStatus;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * The only way the app touches stored data. Reads return copies. Calls run one after another in
 * call order; every write is one transaction.
 */
export interface Repository extends DbStatusSource {
  /** Opens the database and runs pending migrations. Never rejects: the result is the status. */
  open(): Promise<DbStatus>;
  loadSnapshot(from: LocalDate): Promise<StoredSnapshot>;
  /** Writes the whole changeset or nothing. Same keys again = same records (idempotent). */
  commit(changes: Changeset): Promise<void>;
  getRecording(key: RecordingKey): Promise<RecordingRecord | undefined>;
  /** Rejects with a TypeError when `bytes` is not an ArrayBuffer (for example a Blob). */
  putRecording(record: RecordingRecord): Promise<void>;
  deleteRecording(key: RecordingKey): Promise<void>;
  listRecordingKeys(): Promise<RecordingKey[]>;
  getMeta(): Promise<MetaRecord | undefined>;
  /** Clears progress, attempts, sessions and the running session; keeps settings and recordings (G22). */
  resetProgress(): Promise<void>;
  close(): void;
}

/** The engine's ProgressMap from the stored list. */
export function progressMapOf(progress: readonly ItemProgress[]): ProgressMap {
  const map: Partial<Record<ItemId, ItemProgress>> = {};
  for (const item of progress) map[item.id] = item;
  return map;
}

/** Realm-safe: in jsdom tests ArrayBuffer is jsdom's, so `instanceof` gives wrong answers. */
export function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return Object.prototype.toString.call(value) === '[object ArrayBuffer]';
}

/** The error's name (DOMException or Error). Storage never classifies errors with instanceof. */
export function errorName(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    const { name } = error;
    if (typeof name === 'string') return name;
  }
  return 'Error';
}

/** IndexedDB order of string keys (UTF-16 code units, like JavaScript's < on strings). */
export function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/** Read order of the attempts byDate index: date, then the key [sessionId, taskIndex, attemptNo]. */
export function compareAttempts(a: AttemptLog, b: AttemptLog): number {
  return (
    compareStrings(a.date, b.date) ||
    compareStrings(a.sessionId, b.sessionId) ||
    a.taskIndex - b.taskIndex ||
    a.attemptNo - b.attemptNo
  );
}
```

- [ ] **Step 4: Run the test and the type check**

Run: `npx vitest run tests/storage/types.test.ts`

Expected: `Tests  5 passed (5)`.

Run: `npx tsc -b`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/storage/types.ts tests/storage/fixtures.ts tests/storage/types.test.ts
git commit -m "feat(storage): add record types, settings defaults and realm-safe helpers"
```

---

### Task 27: Schema version 1, migration framework, `openAppDb`

**Files:**
- Create: `src/storage/schema.ts`, `src/storage/migrations.ts`, `src/storage/db.ts`
- Test: `tests/storage/migrations.test.ts`

The test covers four things:
- It opens the database from empty and compares the whole schema with the expected one.
- It runs the upgrade loop from every older version. Only `from = 0` exists in Etap 2; the loop is ready for v2.
- A test-only migration v1 → v2 adds an index and transforms data, and every record survives it.
- A failing step aborts the upgrade. A step that fails after its transaction committed is reported now and on every later open.

`db.ts` also defines `StorageOutdatedError` and `isConnectionError`, which Task 29 uses.

- [ ] **Step 1: Write the failing test**

Create `tests/storage/migrations.test.ts`:

```ts
// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ItemId, LocalDate, SessionId } from '../../src/content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../../src/engine/types';
import { openAppDb, StorageIncompleteError } from '../../src/storage/db';
import {
  migrations,
  runMigrations,
  SCHEMA_VERSION,
  type Migration,
} from '../../src/storage/migrations';
import type { AppDbV1, AttemptKey } from '../../src/storage/schema';
import type { MetaRecord, RecordingKey, RecordingRecord, Settings } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  DAY_MS,
  NOW,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
} from './fixtures';

const NAME = 'migrations-test';
const OLD_NOW = NOW - 7 * DAY_MS;

beforeEach(() => {
  // A brand-new, empty IndexedDB for every test.
  globalThis.indexedDB = new IDBFactory();
});

/** Stores, key paths and indexes, sorted: must be equal for a fresh install and every upgrade. */
function describeSchema(db: IDBPDatabase<unknown>) {
  const names = Array.from(db.objectStoreNames).sort();
  const tx = db.transaction(names, 'readonly');
  return names.map((name) => {
    const store = tx.objectStore(name);
    return {
      name,
      keyPath: store.keyPath,
      autoIncrement: store.autoIncrement,
      indexes: Array.from(store.indexNames)
        .sort()
        .map((indexName) => {
          const index = store.index(indexName);
          return {
            indexName,
            keyPath: index.keyPath,
            unique: index.unique,
            multiEntry: index.multiEntry,
          };
        }),
    };
  });
}

/** Builds the database exactly as an older release left it. */
function createAtVersion(version: number, steps: readonly Migration[] = migrations) {
  return openDB(NAME, version, {
    upgrade(db, oldVersion, _newVersion, tx) {
      void runMigrations(db, tx, oldVersion, version, { now: OLD_NOW }, steps);
    },
  });
}

/** Data an older release wrote, per version, with that version's frozen schema type. */
const fixtures: Partial<Record<number, (db: IDBPDatabase<unknown>) => Promise<void>>> = {
  1: async (anyDb) => {
    const db = anyDb as unknown as IDBPDatabase<AppDbV1>;
    await db.put('progress', progressRecord('letter:m', 2));
    await db.put('attempts', attemptRecord('2026-12-09', '2026-12-09#1', 4));
    await db.put('sessions', sessionRecord('2026-12-09#1', '2026-12-09'));
    await db.put('settings', { ...settingsRecord, volume: 1.5 }, 'settings');
    await db.put('sessionState', sessionStateRecord('2026-12-09#1', '2026-12-09'), 'current');
    await db.put('recordings', recordingRecord([0, 1, 2, 253, 254, 255]));
  },
};

async function freshSchema() {
  globalThis.indexedDB = new IDBFactory();
  const db = await openAppDb({ name: NAME, now: () => NOW });
  const schema = describeSchema(db as unknown as IDBPDatabase<unknown>);
  db.close();
  globalThis.indexedDB = new IDBFactory();
  return schema;
}

/** TEST ONLY: what a future version 2 could look like. Written out in full, like a real one. */
interface AppDbV2 extends DBSchema {
  progress: { key: ItemId; value: ItemProgress };
  attempts: {
    key: AttemptKey;
    value: AttemptLog;
    indexes: { byDate: LocalDate; bySession: SessionId; byTarget: ItemId };
  };
  sessions: { key: SessionId; value: SessionRecord; indexes: { byDate: LocalDate } };
  settings: { key: 'settings'; value: Settings };
  sessionState: { key: 'current'; value: SessionState };
  recordings: { key: RecordingKey; value: RecordingRecord };
  meta: { key: 'meta'; value: MetaRecord };
}

/** TEST ONLY: a schema change and a data change in one step, awaiting only requests on `tx`. */
const syntheticV2: Migration = {
  version: 2,
  description: 'TEST ONLY: attempts.byTarget index; settings.volume clamped to 0..1',
  async run(_db, anyTx) {
    const tx = anyTx as unknown as IDBPTransaction<AppDbV2, StoreNames<AppDbV2>[], 'versionchange'>;
    tx.objectStore('attempts').createIndex('byTarget', 'target');
    const old = await tx.objectStore('settings').get('settings');
    if (old) {
      // Every field listed: TypeScript checks the record against the new type exactly.
      const next: Settings = {
        sessionLength: old.sessionLength,
        knownLetters: old.knownLetters,
        extraSessionDate: old.extraSessionDate,
        childName: old.childName,
        showMap: old.showMap,
        volume: Math.min(1, Math.max(0, old.volume)),
      };
      await tx.objectStore('settings').put(next, 'settings');
    }
  },
};

function firstStep(): Migration {
  const [v1] = migrations;
  if (!v1) throw new Error('migration v1 missing');
  return v1;
}

describe('migrations', () => {
  it('lists the steps as 1..N without gaps, and the schema version is N', () => {
    expect(migrations.map((m) => m.version)).toEqual(
      Array.from({ length: SCHEMA_VERSION }, (_, i) => i + 1),
    );
    expect(SCHEMA_VERSION).toBe(1);
  });

  it('opens an empty database at the newest version with the committed schema and meta', async () => {
    const db = await openAppDb({ name: NAME, now: () => NOW });
    expect(db.version).toBe(SCHEMA_VERSION);
    expect(await db.get('meta', 'meta')).toEqual({
      schemaVersion: SCHEMA_VERSION,
      createdAt: NOW,
      migratedAt: NOW,
    });
    // Changing this expectation means a new migration step, never an edit of v1.
    expect(describeSchema(db as unknown as IDBPDatabase<unknown>)).toEqual([
      {
        name: 'attempts',
        keyPath: ['sessionId', 'taskIndex', 'attemptNo'],
        autoIncrement: false,
        indexes: [
          { indexName: 'byDate', keyPath: 'date', unique: false, multiEntry: false },
          { indexName: 'bySession', keyPath: 'sessionId', unique: false, multiEntry: false },
        ],
      },
      { name: 'meta', keyPath: null, autoIncrement: false, indexes: [] },
      { name: 'progress', keyPath: 'id', autoIncrement: false, indexes: [] },
      { name: 'recordings', keyPath: 'key', autoIncrement: false, indexes: [] },
      { name: 'sessionState', keyPath: null, autoIncrement: false, indexes: [] },
      {
        name: 'sessions',
        keyPath: 'id',
        autoIncrement: false,
        indexes: [{ indexName: 'byDate', keyPath: 'date', unique: false, multiEntry: false }],
      },
      { name: 'settings', keyPath: null, autoIncrement: false, indexes: [] },
    ]);
    db.close();
  });

  for (let from = 0; from < SCHEMA_VERSION; from++) {
    it(`upgrades v${String(from)} -> v${String(SCHEMA_VERSION)} to the schema of a fresh install`, async () => {
      const expected = await freshSchema();
      if (from > 0) {
        const old = await createAtVersion(from);
        await fixtures[from]?.(old);
        old.close();
      }
      const db = await openAppDb({ name: NAME, now: () => NOW });
      expect(describeSchema(db as unknown as IDBPDatabase<unknown>)).toEqual(expected);
      expect((await db.get('meta', 'meta'))?.schemaVersion).toBe(SCHEMA_VERSION);
      db.close();
    });
  }

  it('a future v1 -> v2 upgrade keeps every record and runs its data change', async () => {
    const old = await createAtVersion(1);
    await fixtures[1]?.(old);
    old.close();

    const db = (await openAppDb({
      name: NAME,
      migrations: [firstStep(), syntheticV2],
      now: () => NOW,
    })) as unknown as IDBPDatabase<AppDbV2>;

    expect(db.version).toBe(2);
    expect(await db.get('meta', 'meta')).toEqual({
      schemaVersion: 2,
      createdAt: OLD_NOW,
      migratedAt: NOW,
    });
    expect(await db.getAll('progress')).toEqual([progressRecord('letter:m', 2)]);
    expect(await db.getAll('sessions')).toEqual([sessionRecord('2026-12-09#1', '2026-12-09')]);
    expect(await db.getAllFromIndex('attempts', 'byTarget', 'letter:m')).toEqual([
      attemptRecord('2026-12-09', '2026-12-09#1', 4),
    ]);
    expect(await db.get('settings', 'settings')).toEqual({ ...settingsRecord, volume: 1 });
    expect(await db.get('sessionState', 'current')).toEqual(
      sessionStateRecord('2026-12-09#1', '2026-12-09'),
    );
    const recording = await db.get('recordings', 'ph:m');
    expect(recording?.mimeType).toBe('audio/mp4');
    expect(bytesOf(recording?.bytes)).toEqual([0, 1, 2, 253, 254, 255]);
    db.close();
  });

  it('a failing step aborts the upgrade: the old version and the old data stay', async () => {
    const old = await createAtVersion(1);
    await fixtures[1]?.(old);
    old.close();
    const failingV2: Migration = {
      version: 2,
      description: 'TEST ONLY: writes, then fails',
      async run(_db, anyTx) {
        const tx = anyTx as unknown as IDBPTransaction<
          AppDbV1,
          StoreNames<AppDbV1>[],
          'versionchange'
        >;
        await tx.objectStore('settings').put({ ...settingsRecord, volume: 0 }, 'settings');
        throw new Error('step failed');
      },
    };

    await expect(
      openAppDb({ name: NAME, migrations: [firstStep(), failingV2], now: () => NOW }),
    ).rejects.toThrow('step failed');

    const after = await openDB<AppDbV1>(NAME);
    expect(after.version).toBe(1);
    expect(await after.get('settings', 'settings')).toEqual({ ...settingsRecord, volume: 1.5 });
    after.close();
  });

  it('a step that fails after the upgrade committed is reported now and on every later open', async () => {
    // Awaiting tx.done guarantees the commit happens before the step fails: no timers involved.
    const lateV2: Migration = {
      version: 2,
      description: 'TEST ONLY: fails after the upgrade transaction committed',
      async run(_db, tx) {
        await tx.done;
        throw new Error('late failure');
      },
    };
    const steps = [firstStep(), lateV2];

    await expect(openAppDb({ name: NAME, migrations: steps })).rejects.toThrow('late failure');
    const after = await openDB(NAME);
    expect(after.version).toBe(2);
    after.close();
    const again: unknown = await openAppDb({ name: NAME, migrations: steps }).catch(
      (error: unknown) => error,
    );
    expect(again).toMatchObject({ name: 'StorageIncompleteError' });
    expect(again).toBeInstanceOf(StorageIncompleteError);
  });

  it('an older build cannot open a newer database (VersionError)', async () => {
    const newer = await openAppDb({ name: NAME, migrations: [firstStep(), syntheticV2] });
    newer.close();
    await expect(openAppDb({ name: NAME })).rejects.toMatchObject({ name: 'VersionError' });
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/storage/migrations.test.ts`

Expected: FAIL with:
- `Error: Cannot find module '../../src/storage/db' imported from …/tests/storage/migrations.test.ts`
- `Tests  no tests`

- [ ] **Step 3: Write the schema, the migrations and `openAppDb`**

Create `src/storage/schema.ts`:

```ts
import type { DBSchema } from 'idb';
import type { ItemId, LocalDate, SessionId } from '../content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../engine/types';
import type { MetaRecord, RecordingKey, RecordingRecord, Settings } from './types';

/**
 * The database name: a constant that never follows appConfig or BASE_PATH (renaming the app must
 * not orphan the data), specific enough for an origin that several GitHub Pages projects share
 * (G17). Changing it loses every stored record.
 */
export const DB_NAME = 'czytam-z-sowka';

/** Key of an attempt (R3's AttemptLog has no id). Deterministic: a retried write overwrites. */
export type AttemptKey = [SessionId, number, 1 | 2];

/**
 * Schema version 1. FROZEN once released: never edit it. Version N+1 gets its own interface
 * written out in full (idb's store-name inference breaks with Omit<>), and AppDb points to it.
 */
export interface AppDbV1 extends DBSchema {
  progress: { key: ItemId; value: ItemProgress };
  attempts: {
    key: AttemptKey;
    value: AttemptLog;
    indexes: { byDate: LocalDate; bySession: SessionId };
  };
  sessions: { key: SessionId; value: SessionRecord; indexes: { byDate: LocalDate } };
  settings: { key: 'settings'; value: Settings };
  sessionState: { key: 'current'; value: SessionState };
  recordings: { key: RecordingKey; value: RecordingRecord };
  meta: { key: 'meta'; value: MetaRecord };
}

/** The newest schema: what the app reads and writes. */
export type AppDb = AppDbV1;
```

Create `src/storage/migrations.ts`:

```ts
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { EpochMs } from '../content/types';
import type { AppDb, AppDbV1 } from './schema';
import type { MetaRecord } from './types';

/** Untyped handles: each step casts them to the frozen schema of the version it produces. */
export type AnyDb = IDBPDatabase<unknown>;
export type AnyUpgradeTx = IDBPTransaction<unknown, string[], 'versionchange'>;

export interface MigrationContext {
  now: EpochMs;
}

export interface Migration {
  /** The version this step produces. Steps are 1, 2, 3… in order, without gaps. */
  readonly version: number;
  readonly description: string;
  /**
   * Runs inside the upgrade (versionchange) transaction. Schema changes are synchronous. Data
   * changes may await ONLY requests made on `tx`: awaiting anything else (a timer, fetch,
   * blob.arrayBuffer()) lets the transaction commit, and the next request fails.
   */
  run(db: AnyDb, tx: AnyUpgradeTx, ctx: MigrationContext): void | Promise<void>;
}

const v1: Migration = {
  version: 1,
  description:
    'progress, attempts (byDate, bySession), sessions (byDate), settings, sessionState, recordings, meta',
  run(anyDb) {
    const db = anyDb as unknown as IDBPDatabase<AppDbV1>;
    db.createObjectStore('progress', { keyPath: 'id' });
    const attempts = db.createObjectStore('attempts', {
      keyPath: ['sessionId', 'taskIndex', 'attemptNo'],
    });
    attempts.createIndex('byDate', 'date');
    attempts.createIndex('bySession', 'sessionId');
    db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('byDate', 'date');
    db.createObjectStore('settings'); // one record, key 'settings'
    db.createObjectStore('sessionState'); // one record, key 'current'
    db.createObjectStore('recordings', { keyPath: 'key' });
    db.createObjectStore('meta'); // one record, key 'meta'
  },
};

/** Append only. A released step is never edited: a fix is a new step. */
export const migrations: readonly Migration[] = [v1];
export const SCHEMA_VERSION = migrations.length;

/** Runs the steps in (oldVersion, newVersion], then records the version in `meta` (last). */
export async function runMigrations(
  db: AnyDb,
  tx: AnyUpgradeTx,
  oldVersion: number,
  newVersion: number,
  ctx: MigrationContext,
  steps: readonly Migration[] = migrations,
): Promise<void> {
  for (const step of steps) {
    if (step.version > oldVersion && step.version <= newVersion) await step.run(db, tx, ctx);
  }
  const meta = (
    tx as unknown as IDBPTransaction<AppDb, StoreNames<AppDb>[], 'versionchange'>
  ).objectStore('meta');
  const previous = await meta.get('meta');
  const record: MetaRecord = {
    schemaVersion: newVersion,
    createdAt: previous?.createdAt ?? ctx.now,
    migratedAt: ctx.now,
  };
  await meta.put(record, 'meta');
}
```

Create `src/storage/db.ts`:

```ts
import { openDB, type IDBPDatabase } from 'idb';
import type { EpochMs } from '../content/types';
import {
  migrations as defaultMigrations,
  runMigrations,
  type AnyDb,
  type AnyUpgradeTx,
  type Migration,
} from './migrations';
import { DB_NAME, type AppDb } from './schema';
import { errorName } from './types';

export interface OpenAppDbOptions {
  name?: string;
  /** Defaults to the newest version; tests open older versions to build fixtures. */
  version?: number;
  migrations?: readonly Migration[];
  now?: () => EpochMs;
  /** An older connection (another window of the app) keeps this upgrade waiting. */
  onBlocked?: () => void;
}

/** The database is at a version whose migration did not finish. Never retried. */
export class StorageIncompleteError extends Error {
  override readonly name = 'StorageIncompleteError';
  constructor(version: number, schemaVersion: number | null) {
    super(`Database version ${version}, migrations finished only up to ${String(schemaVersion)}`);
  }
}

/** A newer version of the app upgraded the database: this page must reload. */
export class StorageOutdatedError extends Error {
  override readonly name = 'StorageOutdatedError';
  constructor() {
    super('A newer version of the app upgraded the database; reload this page.');
  }
}

/** InvalidStateError: connection closed or closing. UnknownError: WebKit "server lost". */
export function isConnectionError(error: unknown): boolean {
  const name = errorName(error);
  return name === 'InvalidStateError' || name === 'UnknownError';
}

/**
 * Opens the database and runs the pending migrations in the upgrade transaction. A failing step
 * aborts that transaction, so the database keeps its old version and data, and the step's own
 * error is thrown.
 */
export async function openAppDb(options: OpenAppDbOptions = {}): Promise<IDBPDatabase<AppDb>> {
  const steps = options.migrations ?? defaultMigrations;
  const version = options.version ?? steps.length;
  const now = options.now ?? Date.now;
  const upgrade: { done: Promise<void>; failed: boolean; error: unknown } = {
    done: Promise.resolve(),
    failed: false,
    error: undefined,
  };
  let db: IDBPDatabase<AppDb>;
  try {
    db = await openDB<AppDb>(options.name ?? DB_NAME, version, {
      // Synchronous on purpose: an async callback here fails no-misused-promises, and the
      // steps' promise is kept in `upgrade` instead.
      upgrade(database, oldVersion, newVersion, transaction) {
        // idb creates a `done` promise for every transaction; after an abort nobody awaits it.
        transaction.done.catch(() => undefined);
        upgrade.done = runMigrations(
          database as unknown as AnyDb,
          transaction as unknown as AnyUpgradeTx,
          oldVersion,
          newVersion ?? version,
          { now: now() },
          steps,
        ).catch((error: unknown) => {
          upgrade.failed = true;
          upgrade.error = error;
          try {
            transaction.abort();
          } catch {
            // The transaction has already finished: handled after openDB below.
          }
        });
      },
      blocked() {
        options.onBlocked?.();
      },
    });
  } catch (error) {
    throw upgrade.failed ? upgrade.error : error;
  }
  // A step that awaited non-IndexedDB work let the transaction commit before it failed: the
  // database is at the new version, but the step did not finish. Never hand out that connection.
  await upgrade.done;
  if (upgrade.failed) {
    db.close();
    throw upgrade.error;
  }
  // runMigrations writes meta last, in the same transaction as the steps: a mismatch means an
  // earlier upgrade committed without finishing.
  const meta = await db.get('meta', 'meta');
  if (meta?.schemaVersion !== db.version) {
    db.close();
    throw new StorageIncompleteError(db.version, meta?.schemaVersion ?? null);
  }
  return db;
}
```

- [ ] **Step 4: Run the test and the type check**

Run: `npx vitest run tests/storage/migrations.test.ts`

Expected:
- `Tests  7 passed (7)`.
- No `Unhandled Rejection`: `openAppDb` catches the aborted upgrade's `transaction.done`.

Run: `npx tsc -b`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/storage/schema.ts src/storage/migrations.ts src/storage/db.ts tests/storage/migrations.test.ts
git commit -m "feat(storage): add schema v1, ordered migrations and a guarded openAppDb"
```

---

### Task 28: IndexedDB repository (one queue, one transaction per call)

**Files:**
- Create: `src/storage/idbRepository.ts`
- Test: `tests/storage/idbRepository.test.ts`, `tests/storage/noIndexedDb.test.ts`

This is the first, plain version of the repository:
- Every call waits for the previous one (one promise queue).
- `commit` issues every write before its first `await` and aborts the transaction when a `put` throws synchronously.
- `loadSnapshot` reads everything in one read-only transaction.
- `putRecording` refuses anything but an `ArrayBuffer` before it touches the database.

Task 29 adds lost connections, `versionchange`, `blocked` and `VersionError`.

- [ ] **Step 1: Write the failing tests**

Create `tests/storage/idbRepository.test.ts`:

```ts
// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { DEFAULT_SETTINGS, type DbStatus } from '../../src/storage/types';
import {
  attemptRecord,
  bytesOf,
  NOW,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
} from './fixtures';

const NAME = 'repository-test';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

function repository() {
  return createIdbRepository({ name: NAME, now: () => NOW });
}

describe('open and status', () => {
  it('starts as "opening" and becomes "open" with the version; subscribers hear it', async () => {
    const repo = repository();
    const seen: DbStatus[] = [];
    repo.subscribe(() => seen.push(repo.getStatus()));
    expect(repo.getStatus()).toEqual({ kind: 'opening' });
    await expect(repo.open()).resolves.toEqual({ kind: 'open', version: 1 });
    expect(seen).toEqual([{ kind: 'open', version: 1 }]);
    expect(await repo.getMeta()).toEqual({ schemaVersion: 1, createdAt: NOW, migratedAt: NOW });
    repo.close();
  });

  it('getStatus returns the same object until the status changes (useSyncExternalStore)', async () => {
    const repo = repository();
    await repo.open();
    expect(repo.getStatus()).toBe(repo.getStatus());
    repo.close();
  });
});

describe('progress, attempts, sessions, settings', () => {
  it('reads back what commit wrote, in index order, from the given day on', async () => {
    const repo = repository();
    await repo.commit({
      progress: [progressRecord('syl:ma', 0), progressRecord('letter:m', 2)],
      attempts: [
        attemptRecord('2026-12-10', '2026-12-10#1', 2, 2),
        attemptRecord('2026-12-10', '2026-12-10#1', 2, 1),
        attemptRecord('2026-12-09', '2026-12-09#1', 7),
        attemptRecord('2026-12-08', '2026-12-08#1', 1),
      ],
      session: sessionRecord('2026-12-10#1', '2026-12-10'),
      settings: settingsRecord,
    });
    await repo.commit({ session: sessionRecord('2026-12-09#1', '2026-12-09') });

    const snapshot = await repo.loadSnapshot('2026-12-09');

    expect(snapshot.progress.map((p) => p.id)).toEqual(['letter:m', 'syl:ma']);
    expect(snapshot.progress[0]).toEqual(progressRecord('letter:m', 2));
    expect(snapshot.attempts.map((a) => [a.date, a.taskIndex, a.attemptNo])).toEqual([
      ['2026-12-09', 7, 1],
      ['2026-12-10', 2, 1],
      ['2026-12-10', 2, 2],
    ]);
    expect(snapshot.sessions.map((s) => s.id)).toEqual(['2026-12-09#1', '2026-12-10#1']);
    expect(snapshot.settings).toEqual(settingsRecord);
    expect(snapshot.sessionState).toBeNull();
    repo.close();
  });

  it('keeps every session (E0 status needs old ones), but attempts only from the given day', async () => {
    const repo = repository();
    await repo.commit({ session: sessionRecord('2026-11-01#1', '2026-11-01') });
    await repo.commit({ attempts: [attemptRecord('2026-11-01', '2026-11-01#1', 0)] });
    const snapshot = await repo.loadSnapshot('2026-12-01');
    expect(snapshot.sessions.map((s) => s.id)).toEqual(['2026-11-01#1']);
    expect(snapshot.attempts).toEqual([]);
    repo.close();
  });

  it('saves the running session, replaces it, and deletes it with null', async () => {
    const repo = repository();
    const first = sessionStateRecord('2026-12-10#1', '2026-12-10');
    await repo.commit({ sessionState: first });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toEqual(first);
    const second = { ...first, warmupTarget: 2 };
    await repo.commit({ progress: [progressRecord('letter:m')], sessionState: second });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toEqual(second);
    await repo.commit({ progress: [progressRecord('letter:m', 2)] });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toEqual(second);
    await repo.commit({ sessionState: null });
    expect((await repo.loadSnapshot('2026-12-10')).sessionState).toBeNull();
    repo.close();
  });

  it('fills in default settings when none are stored', async () => {
    const repo = repository();
    expect((await repo.loadSnapshot('2026-12-01')).settings).toEqual(DEFAULT_SETTINGS);
    repo.close();
  });

  it('commit is all or nothing: a record it cannot store writes nothing', async () => {
    const repo = repository();
    const noId = { ...progressRecord('letter:a'), id: undefined };
    const error: unknown = await repo
      .commit({
        progress: [progressRecord('letter:m'), noId as unknown as typeof noId & { id: 'letter:a' }],
      })
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ name: 'DataError' });
    expect((await repo.loadSnapshot('2026-01-01')).progress).toEqual([]);
    repo.close();
  });

  it('commit is idempotent: the same changeset twice gives the same records', async () => {
    const repo = repository();
    const changes = {
      progress: [progressRecord('letter:m')],
      attempts: [attemptRecord('2026-12-10', '2026-12-10#1', 0)],
      session: sessionRecord('2026-12-10#1', '2026-12-10'),
    };
    await repo.commit(changes);
    const once = await repo.loadSnapshot('2026-12-01');
    await repo.commit(changes);
    expect(await repo.loadSnapshot('2026-12-01')).toEqual(once);
    expect(once.attempts).toHaveLength(1);
    repo.close();
  });

  it('resetProgress clears progress, attempts, sessions and the running session; keeps settings and recordings', async () => {
    const repo = repository();
    await repo.commit({
      progress: [progressRecord('letter:m')],
      attempts: [attemptRecord('2026-12-10', '2026-12-10#1', 0)],
      session: sessionRecord('2026-12-10#1', '2026-12-10'),
      settings: settingsRecord,
      sessionState: sessionStateRecord('2026-12-10#1', '2026-12-10'),
    });
    await repo.putRecording(recordingRecord([1, 2, 3]));
    await repo.resetProgress();
    const snapshot = await repo.loadSnapshot('2026-01-01');
    expect(snapshot).toEqual({
      progress: [],
      attempts: [],
      sessions: [],
      settings: settingsRecord,
      sessionState: null,
    });
    expect(await repo.listRecordingKeys()).toEqual(['ph:m']);
    repo.close();
  });
});

describe('recordings', () => {
  it('stores ArrayBuffer + mimeType and reads the same bytes back', async () => {
    const repo = repository();
    const record = recordingRecord([0, 1, 2, 253, 254, 255]);
    await repo.putRecording(record);
    const back = await repo.getRecording('ph:m');
    expect(back?.mimeType).toBe('audio/mp4');
    expect(back?.durationMs).toBe(900);
    expect(Object.prototype.toString.call(back?.bytes)).toBe('[object ArrayBuffer]');
    expect(bytesOf(back?.bytes)).toEqual([0, 1, 2, 253, 254, 255]);
    expect(back?.bytes).not.toBe(record.bytes);
    expect(await repo.listRecordingKeys()).toEqual(['ph:m']);
    await repo.deleteRecording('ph:m');
    expect(await repo.getRecording('ph:m')).toBeUndefined();
    repo.close();
  });

  it('refuses a Blob before touching the database', async () => {
    const repo = repository();
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' });
    await expect(
      repo.putRecording({ ...recordingRecord([]), bytes: blob as unknown as ArrayBuffer }),
    ).rejects.toThrow(TypeError);
    expect(await repo.listRecordingKeys()).toEqual([]);
    repo.close();
  });
});
```

Create `tests/storage/noIndexedDb.test.ts`. It has no fake-indexeddb, like a browser without IndexedDB:

```ts
// @vitest-environment node
// No fake-indexeddb here: like a browser without IndexedDB.
import { expect, it } from 'vitest';
import { createIdbRepository } from '../../src/storage/idbRepository';

it('without IndexedDB: open() resolves "unavailable" (ReferenceError) and never throws', async () => {
  expect(typeof indexedDB).toBe('undefined');
  const repo = createIdbRepository({ name: 'none' });
  await expect(repo.open()).resolves.toEqual({ kind: 'unavailable', error: 'ReferenceError' });
  expect(repo.getStatus()).toEqual({ kind: 'unavailable', error: 'ReferenceError' });
  await expect(repo.loadSnapshot('2026-12-10')).rejects.toMatchObject({ name: 'ReferenceError' });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/storage/idbRepository.test.ts tests/storage/noIndexedDb.test.ts`

Expected: FAIL with:
- `Error: Cannot find module '../../src/storage/idbRepository' imported from …/tests/storage/idbRepository.test.ts` (and the same for `noIndexedDb.test.ts`)
- `Test Files  2 failed (2)`

- [ ] **Step 3: Write `src/storage/idbRepository.ts`**

```ts
import type { IDBPDatabase } from 'idb';
import type { LocalDate } from '../content/types';
import { openAppDb, type OpenAppDbOptions } from './db';
import type { AppDb } from './schema';
import {
  errorName,
  isArrayBuffer,
  normalizeSettings,
  type Changeset,
  type DbStatus,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type StoredSnapshot,
} from './types';

type Db = IDBPDatabase<AppDb>;

export type IdbRepositoryOptions = Omit<OpenAppDbOptions, 'onBlocked'>;

/** Stores that loadSnapshot reads and commit writes. */
const SNAPSHOT_STORES = ['progress', 'attempts', 'sessions', 'settings', 'sessionState'] as const;

/**
 * The IndexedDB repository. Every call goes through one queue, so writes land in call order.
 */
export function createIdbRepository(options: IdbRepositoryOptions = {}): Repository {
  let status: DbStatus = { kind: 'opening' };
  const listeners = new Set<() => void>();
  let current: Db | null = null;
  let opening: Promise<Db> | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  function setStatus(next: DbStatus): void {
    status = next;
    for (const listener of listeners) listener();
  }

  function connect(): Promise<Db> {
    if (current) return Promise.resolve(current);
    opening ??= openAppDb(options)
      .then((db) => {
        current = db;
        setStatus({ kind: 'open', version: db.version });
        return db;
      })
      .catch((error: unknown) => {
        setStatus({ kind: 'unavailable', error: errorName(error) });
        throw error;
      })
      .finally(() => {
        opening = null;
      });
    return opening;
  }

  async function run<T>(op: (db: Db) => Promise<T>): Promise<T> {
    return op(await connect());
  }

  function enqueue<T>(op: (db: Db) => Promise<T>): Promise<T> {
    const result = queue.then(
      () => run(op),
      () => run(op),
    );
    queue = result.catch(() => undefined);
    return result;
  }

  return {
    getStatus: () => status,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    open() {
      return enqueue(() => Promise.resolve()).then(
        () => status,
        () => status,
      );
    },

    loadSnapshot(from: LocalDate) {
      return enqueue(async (db): Promise<StoredSnapshot> => {
        const tx = db.transaction(SNAPSHOT_STORES, 'readonly');
        // Every request is issued before the first await (CLAUDE.md: transactions).
        const [progress, attempts, sessions, settings, sessionState] = await Promise.all([
          tx.objectStore('progress').getAll(),
          tx.objectStore('attempts').index('byDate').getAll(IDBKeyRange.lowerBound(from)),
          tx.objectStore('sessions').getAll(),
          tx.objectStore('settings').get('settings'),
          tx.objectStore('sessionState').get('current'),
          tx.done,
        ]);
        return {
          progress,
          attempts,
          sessions,
          settings: normalizeSettings(settings),
          sessionState: sessionState ?? null,
        };
      });
    },

    commit(changes: Changeset) {
      return enqueue(async (db) => {
        const tx = db.transaction(SNAPSHOT_STORES, 'readwrite');
        const writes: Promise<unknown>[] = [];
        try {
          for (const item of changes.progress ?? []) {
            writes.push(tx.objectStore('progress').put(item));
          }
          for (const attempt of changes.attempts ?? []) {
            writes.push(tx.objectStore('attempts').put(attempt));
          }
          if (changes.session) writes.push(tx.objectStore('sessions').put(changes.session));
          if (changes.settings) {
            writes.push(tx.objectStore('settings').put(changes.settings, 'settings'));
          }
          if (changes.sessionState === null) {
            writes.push(tx.objectStore('sessionState').delete('current'));
          } else if (changes.sessionState) {
            writes.push(tx.objectStore('sessionState').put(changes.sessionState, 'current'));
          }
        } catch (error) {
          // put() throws synchronously for a record it cannot store (DataError: no key,
          // DataCloneError). That does not abort the transaction: without abort() the records
          // issued before it would be committed.
          tx.abort();
          await Promise.allSettled([...writes, tx.done]);
          throw error;
        }
        await Promise.all([...writes, tx.done]);
      });
    },

    getRecording(key: RecordingKey) {
      return enqueue((db) => db.get('recordings', key));
    },

    putRecording(record: RecordingRecord) {
      if (!isArrayBuffer(record.bytes)) {
        return Promise.reject(
          new TypeError('Recording bytes must be an ArrayBuffer (never a Blob: WebKit 235687)'),
        );
      }
      return enqueue(async (db) => {
        await db.put('recordings', record);
      });
    },

    deleteRecording(key: RecordingKey) {
      return enqueue((db) => db.delete('recordings', key));
    },

    listRecordingKeys() {
      return enqueue((db) => db.getAllKeys('recordings'));
    },

    getMeta() {
      return enqueue((db) => db.get('meta', 'meta'));
    },

    resetProgress() {
      return enqueue(async (db) => {
        const tx = db.transaction(
          ['progress', 'attempts', 'sessions', 'sessionState'],
          'readwrite',
        );
        await Promise.all([
          tx.objectStore('progress').clear(),
          tx.objectStore('attempts').clear(),
          tx.objectStore('sessions').clear(),
          tx.objectStore('sessionState').clear(),
          tx.done,
        ]);
      });
    },

    close() {
      current?.close();
      current = null;
    },
  };
}
```

- [ ] **Step 4: Run the tests and the type check**

Run: `npx vitest run tests/storage/idbRepository.test.ts tests/storage/noIndexedDb.test.ts`

Expected: `Tests  12 passed (12)`.

Run: `npx tsc -b`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/storage/idbRepository.ts tests/storage/idbRepository.test.ts tests/storage/noIndexedDb.test.ts
git commit -m "feat(storage): add the IndexedDB repository with one transaction per call"
```

---

### Task 29: Reopen once and retry once; `versionchange`, `blocked`, `VersionError`

**Files:**
- Modify: `src/storage/idbRepository.ts` (whole file below)
- Test: `tests/storage/reconnect.test.ts`

The rules (R2), all tested without timers:
- A lost connection (`InvalidStateError` while closing, or WebKit's `UnknownError` "server lost") is closed, reopened once, and the call is retried once. A second failure is reported.
- `QuotaExceededError` is never retried.
- A retried write never lands after a newer one, because the queue is shared.
- `versionchange` means a newer app version opened the database elsewhere. The connection closes, the status becomes `outdated`, and later calls reject with `StorageOutdatedError`.
- `blocked` means an older window keeps its connection. The status is `blocked` until it closes.
- `VersionError` means this build is older than the database. The status is `outdated`.

- [ ] **Step 1: Write the failing test**

Create `tests/storage/reconnect.test.ts`:

```ts
// @vitest-environment node
import 'fake-indexeddb/auto';
import { forceCloseDatabase, IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openAppDb } from '../../src/storage/db';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { migrations, type Migration } from '../../src/storage/migrations';
import { NOW, progressRecord } from './fixtures';

const NAME = 'reconnect-test';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

function repository(extra: { migrations?: readonly Migration[] } = {}) {
  return createIdbRepository({ name: NAME, now: () => NOW, ...extra });
}

/** TEST ONLY: version 2 without changes, to have a newer schema around. */
const emptyV2: Migration = {
  version: 2,
  description: 'TEST ONLY: no changes',
  run: () => undefined,
};

function v1(): Migration {
  const [step] = migrations;
  if (!step) throw new Error('migration v1 missing');
  return step;
}

function domException(name: string): DOMException {
  return new DOMException(`simulated ${name}`, name);
}

describe('lost connections', () => {
  /** Makes the next `times` readwrite transactions throw a DOMException `name`; reads still work. */
  function failWrites(name: string, times = Number.POSITIVE_INFINITY) {
    const original = IDBDatabase.prototype.transaction;
    let left = times;
    return vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(function (
      this: IDBDatabase,
      ...args: Parameters<IDBDatabase['transaction']>
    ) {
      if (args[1] === 'readwrite' && left > 0) {
        left--;
        throw domException(name);
      }
      return original.apply(this, args);
    });
  }

  function writeAttempts(spy: ReturnType<typeof failWrites>): number {
    return spy.mock.calls.filter(([, mode]) => mode === 'readwrite').length;
  }

  it('reopens after the browser closed the connection ("close" event)', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    const repo = repository();
    await repo.commit({ progress: [progressRecord('letter:m', 1)] });
    const first = open.mock.results[0];
    if (first?.type !== 'return') throw new Error('indexedDB.open was not called');
    forceCloseDatabase(first.value.result as unknown as typeof IDBDatabase);

    expect((await repo.loadSnapshot('2026-01-01')).progress.map((p) => p.box)).toEqual([1]);
    expect(open).toHaveBeenCalledTimes(2);
    repo.close();
  });

  it('InvalidStateError (connection closing): reopens once and retries once', async () => {
    const repo = repository();
    await repo.open();
    const open = vi.spyOn(indexedDB, 'open');
    const transaction = failWrites('InvalidStateError', 1);
    await repo.commit({ progress: [progressRecord('letter:m', 3)] });
    expect(writeAttempts(transaction)).toBe(2);
    expect(open).toHaveBeenCalledTimes(1);
    expect((await repo.loadSnapshot('2026-01-01')).progress.map((p) => p.box)).toEqual([3]);
    repo.close();
  });

  it('UnknownError ("server lost") twice: retried once, then reported', async () => {
    const repo = repository();
    await repo.open();
    const transaction = failWrites('UnknownError');
    await expect(repo.commit({ progress: [progressRecord('letter:m')] })).rejects.toMatchObject({
      name: 'UnknownError',
    });
    expect(writeAttempts(transaction)).toBe(2);
    repo.close();
  });

  it('QuotaExceededError is never retried', async () => {
    const repo = repository();
    await repo.open();
    const transaction = failWrites('QuotaExceededError');
    await expect(repo.commit({ progress: [progressRecord('letter:m')] })).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });
    expect(writeAttempts(transaction)).toBe(1);
    repo.close();
  });

  it('a retried write never lands after a newer one (one queue)', async () => {
    const repo = repository();
    await repo.open();
    failWrites('InvalidStateError', 1);
    const older = repo.commit({ progress: [progressRecord('letter:m', 1)] });
    const newer = repo.commit({ progress: [progressRecord('letter:m', 2)] });
    await Promise.all([older, newer]);
    expect((await repo.loadSnapshot('2026-01-01')).progress.map((p) => p.box)).toEqual([2]);
    repo.close();
  });
});

describe('other windows and versions', () => {
  it('a newer version elsewhere (versionchange): closes, reports "outdated", refuses calls', async () => {
    const repo = repository();
    await repo.open();
    const newer = await openDB(NAME, 2);
    expect(newer.version).toBe(2);
    expect(repo.getStatus()).toEqual({ kind: 'outdated' });
    await expect(repo.loadSnapshot('2026-01-01')).rejects.toMatchObject({
      name: 'StorageOutdatedError',
    });
    newer.close();
  });

  it('an older window that keeps its connection: "blocked" until it closes, then "open"', async () => {
    const old = await openAppDb({ name: NAME, migrations: [v1()] });
    old.addEventListener('versionchange', () => undefined); // ignores the request, stays open
    const repo = repository({ migrations: [v1(), emptyV2] });
    const opened = repo.open();
    await vi.waitFor(() => {
      expect(repo.getStatus()).toEqual({ kind: 'blocked' });
    });
    old.close();
    await expect(opened).resolves.toEqual({ kind: 'open', version: 2 });
    repo.close();
  });

  it('an older build than the database (VersionError): "outdated"', async () => {
    const newer = await openAppDb({ name: NAME, migrations: [v1(), emptyV2] });
    newer.close();
    const repo = repository();
    await expect(repo.open()).resolves.toEqual({ kind: 'outdated' });
    await expect(repo.getMeta()).rejects.toMatchObject({ name: 'StorageOutdatedError' });
  });

  it('a failing migration: "unavailable" with the error name, data untouched', async () => {
    const old = await openAppDb({ name: NAME, migrations: [v1()] });
    old.close();
    const failing: Migration = {
      version: 2,
      description: 'TEST ONLY: fails',
      run: () => {
        throw new RangeError('broken step');
      },
    };
    const repo = repository({ migrations: [v1(), failing] });
    await expect(repo.open()).resolves.toEqual({ kind: 'unavailable', error: 'RangeError' });
    const after = await openDB(NAME);
    expect(after.version).toBe(1);
    after.close();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/storage/reconnect.test.ts`

Expected: FAIL with `Tests  7 failed | 2 passed (9)`. The two passing tests are the Quota test and the failing-migration test. The failures:
- `reopens after the browser closed the connection ("close" event)`: `InvalidStateError`.
- `InvalidStateError (connection closing): reopens once and retries once`: `InvalidStateError: simulated InvalidStateError`.
- `UnknownError ("server lost") twice: retried once, then reported`: `AssertionError: expected 1 to be 2 // Object.is equality`.
- `a retried write never lands after a newer one (one queue)`: `InvalidStateError`.
- `a newer version elsewhere (versionchange): …`: `Test timed out in 5000ms.`
- `an older window that keeps its connection: …`: `expected { kind: 'opening' } to deeply equal { kind: 'blocked' }`.
- `an older build than the database (VersionError): "outdated"`: `expected { kind: 'unavailable', …(1) } to deeply equal { kind: 'outdated' }`.

- [ ] **Step 3: Replace `src/storage/idbRepository.ts` with the final version**

```ts
import type { IDBPDatabase } from 'idb';
import type { LocalDate } from '../content/types';
import { isConnectionError, openAppDb, StorageOutdatedError, type OpenAppDbOptions } from './db';
import type { AppDb } from './schema';
import {
  errorName,
  isArrayBuffer,
  normalizeSettings,
  type Changeset,
  type DbStatus,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type StoredSnapshot,
} from './types';

type Db = IDBPDatabase<AppDb>;

export type IdbRepositoryOptions = Omit<OpenAppDbOptions, 'onBlocked'>;

/** Stores that loadSnapshot reads and commit writes. */
const SNAPSHOT_STORES = ['progress', 'attempts', 'sessions', 'settings', 'sessionState'] as const;

/**
 * The IndexedDB repository. Reliability rules (CLAUDE.md):
 * - every call goes through one queue, so writes land in call order;
 * - a lost connection (InvalidStateError, UnknownError) is closed, reopened once and the call is
 *   retried once; anything else, or a second failure, is reported;
 * - `versionchange` (a newer app version elsewhere) closes the connection: status "outdated".
 */
export function createIdbRepository(options: IdbRepositoryOptions = {}): Repository {
  let status: DbStatus = { kind: 'opening' };
  const listeners = new Set<() => void>();
  let current: Db | null = null;
  let opening: Promise<Db> | null = null;
  let outdated = false;
  let queue: Promise<unknown> = Promise.resolve();

  function setStatus(next: DbStatus): void {
    status = next;
    for (const listener of listeners) listener();
  }

  function forget(db: Db): void {
    if (current === db) current = null;
    db.close();
  }

  function connect(): Promise<Db> {
    if (outdated) return Promise.reject(new StorageOutdatedError());
    if (current) return Promise.resolve(current);
    opening ??= openAppDb({
      ...options,
      onBlocked: () => {
        setStatus({ kind: 'blocked' });
      },
    })
      .then((db) => {
        // The browser closed the connection (storage cleared, WebKit "server lost"): reopen
        // on the next call.
        db.addEventListener('close', () => {
          if (current === db) current = null;
        });
        db.addEventListener('versionchange', () => {
          outdated = true;
          forget(db);
          setStatus({ kind: 'outdated' });
        });
        current = db;
        setStatus({ kind: 'open', version: db.version });
        return db;
      })
      .catch((error: unknown) => {
        if (errorName(error) === 'VersionError') {
          // This build is older than the database: a newer version of the app is installed.
          outdated = true;
          setStatus({ kind: 'outdated' });
        } else {
          setStatus({ kind: 'unavailable', error: errorName(error) });
        }
        throw error;
      })
      .finally(() => {
        opening = null;
      });
    return opening;
  }

  async function run<T>(op: (db: Db) => Promise<T>): Promise<T> {
    const db = await connect();
    try {
      return await op(db);
    } catch (error) {
      if (outdated || !isConnectionError(error)) throw error;
      forget(db);
      return op(await connect());
    }
  }

  function enqueue<T>(op: (db: Db) => Promise<T>): Promise<T> {
    const result = queue.then(
      () => run(op),
      () => run(op),
    );
    queue = result.catch(() => undefined);
    return result;
  }

  return {
    getStatus: () => status,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    open() {
      return enqueue(() => Promise.resolve()).then(
        () => status,
        () => status,
      );
    },

    loadSnapshot(from: LocalDate) {
      return enqueue(async (db): Promise<StoredSnapshot> => {
        const tx = db.transaction(SNAPSHOT_STORES, 'readonly');
        // Every request is issued before the first await (CLAUDE.md: transactions).
        const [progress, attempts, sessions, settings, sessionState] = await Promise.all([
          tx.objectStore('progress').getAll(),
          tx.objectStore('attempts').index('byDate').getAll(IDBKeyRange.lowerBound(from)),
          tx.objectStore('sessions').getAll(),
          tx.objectStore('settings').get('settings'),
          tx.objectStore('sessionState').get('current'),
          tx.done,
        ]);
        return {
          progress,
          attempts,
          sessions,
          settings: normalizeSettings(settings),
          sessionState: sessionState ?? null,
        };
      });
    },

    commit(changes: Changeset) {
      return enqueue(async (db) => {
        const tx = db.transaction(SNAPSHOT_STORES, 'readwrite');
        const writes: Promise<unknown>[] = [];
        try {
          for (const item of changes.progress ?? []) {
            writes.push(tx.objectStore('progress').put(item));
          }
          for (const attempt of changes.attempts ?? []) {
            writes.push(tx.objectStore('attempts').put(attempt));
          }
          if (changes.session) writes.push(tx.objectStore('sessions').put(changes.session));
          if (changes.settings) {
            writes.push(tx.objectStore('settings').put(changes.settings, 'settings'));
          }
          if (changes.sessionState === null) {
            writes.push(tx.objectStore('sessionState').delete('current'));
          } else if (changes.sessionState) {
            writes.push(tx.objectStore('sessionState').put(changes.sessionState, 'current'));
          }
        } catch (error) {
          // put() throws synchronously for a record it cannot store (DataError: no key,
          // DataCloneError). That does not abort the transaction: without abort() the records
          // issued before it would be committed.
          tx.abort();
          await Promise.allSettled([...writes, tx.done]);
          throw error;
        }
        await Promise.all([...writes, tx.done]);
      });
    },

    getRecording(key: RecordingKey) {
      return enqueue((db) => db.get('recordings', key));
    },

    putRecording(record: RecordingRecord) {
      if (!isArrayBuffer(record.bytes)) {
        return Promise.reject(
          new TypeError('Recording bytes must be an ArrayBuffer (never a Blob: WebKit 235687)'),
        );
      }
      return enqueue(async (db) => {
        await db.put('recordings', record);
      });
    },

    deleteRecording(key: RecordingKey) {
      return enqueue((db) => db.delete('recordings', key));
    },

    listRecordingKeys() {
      return enqueue((db) => db.getAllKeys('recordings'));
    },

    getMeta() {
      return enqueue((db) => db.get('meta', 'meta'));
    },

    resetProgress() {
      return enqueue(async (db) => {
        const tx = db.transaction(
          ['progress', 'attempts', 'sessions', 'sessionState'],
          'readwrite',
        );
        await Promise.all([
          tx.objectStore('progress').clear(),
          tx.objectStore('attempts').clear(),
          tx.objectStore('sessions').clear(),
          tx.objectStore('sessionState').clear(),
          tx.done,
        ]);
      });
    },

    close() {
      if (current) forget(current);
    },
  };
}
```

- [ ] **Step 4: Run every storage test and the type check**

Run: `npx vitest run tests/storage`

Expected: `Test Files  5 passed (5)` and `Tests  33 passed (33)` (5 + 7 + 11 + 1 + 9).

Run: `npx tsc -b`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/storage/idbRepository.ts tests/storage/reconnect.test.ts
git commit -m "feat(storage): reopen once and retry once on lost connections; report newer versions"
```

---

### Task 30: In-memory repository with the same behaviour

**Files:**
- Create: `src/storage/memoryRepository.ts`
- Test: `tests/storage/memoryRepository.test.ts`

The simulation (Task 33) and the panel tests (Task 31) use this repository. A fast-check test proves that random changesets give the same snapshots as the IndexedDB repository. The changesets include settings and the running session (`null` deletes it).

- [ ] **Step 1: Write the failing test**

Create `tests/storage/memoryRepository.test.ts`:

```ts
// @vitest-environment node
import 'fake-indexeddb/auto';
import fc from 'fast-check';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Box, ItemId, LocalDate } from '../../src/content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../../src/engine/types';
import { createIdbRepository } from '../../src/storage/idbRepository';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import type { Changeset } from '../../src/storage/types';
import {
  attemptRecord,
  progressRecord,
  recordingRecord,
  sessionRecord,
  sessionStateRecord,
  settingsRecord,
} from './fixtures';

const day: fc.Arbitrary<LocalDate> = fc
  .integer({ min: 0, max: 30 })
  .map((n) => new Date(Date.UTC(2026, 11, 1) + n * 86_400_000).toISOString().slice(0, 10));
const itemId = fc.constantFrom<ItemId>('letter:m', 'letter:a', 'syl:ma', 'word:mama', 'phon:k');

const progress: fc.Arbitrary<ItemProgress> = fc
  .record({ id: itemId, box: fc.constantFrom<Box>(0, 1, 2, 3, 4, 5), dueDate: day })
  .map(({ id, box, dueDate }) => ({ ...progressRecord(id, box), dueDate }));

const attempt: fc.Arbitrary<AttemptLog> = fc
  .record({
    date: day,
    session: fc.integer({ min: 1, max: 2 }),
    taskIndex: fc.integer({ min: 0, max: 19 }),
    attemptNo: fc.constantFrom<1 | 2>(1, 2),
  })
  .map(({ date, session, taskIndex, attemptNo }) =>
    attemptRecord(date, `${date}#${String(session)}`, taskIndex, attemptNo),
  );

const session: fc.Arbitrary<SessionRecord> = fc
  .record({ date: day, n: fc.integer({ min: 1, max: 2 }), tasks: fc.integer({ min: 0, max: 20 }) })
  .map(({ date, n, tasks }) => ({ ...sessionRecord(`${date}#${String(n)}`, date), tasks }));

const sessionState: fc.Arbitrary<SessionState | null> = fc.option(
  fc
    .record({ date: day, warmupTarget: fc.integer({ min: 0, max: 3 }) })
    .map(({ date, warmupTarget }) => ({ ...sessionStateRecord(`${date}#1`, date), warmupTarget })),
  { nil: null },
);

const changeset: fc.Arbitrary<Changeset> = fc.record(
  {
    progress: fc.array(progress, { maxLength: 3 }),
    attempts: fc.array(attempt, { maxLength: 4 }),
    session,
    settings: fc.constant(settingsRecord),
    sessionState,
  },
  { requiredKeys: [] },
);

describe('memory repository', () => {
  it('reads back exactly what the IndexedDB repository does (fast-check)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(changeset, { maxLength: 6 }), day, async (changes, from) => {
        globalThis.indexedDB = new IDBFactory();
        const idb = createIdbRepository({ name: 'equivalence' });
        const memory = createMemoryRepository();
        for (const c of changes) {
          await idb.commit(c);
          await memory.commit(c);
        }
        expect(await memory.loadSnapshot(from)).toEqual(await idb.loadSnapshot(from));
        idb.close();
      }),
      { seed: 42, numRuns: 60 },
    );
  });

  it('copies on the way in and out, like IndexedDB', async () => {
    const memory = createMemoryRepository();
    const record = progressRecord('letter:m', 1);
    await memory.commit({ progress: [record] });
    record.box = 5;
    const [stored] = (await memory.loadSnapshot('2026-01-01')).progress;
    expect(stored?.box).toBe(1);
    if (stored) stored.box = 4;
    expect((await memory.loadSnapshot('2026-01-01')).progress[0]?.box).toBe(1);
  });

  it('resetProgress keeps settings and recordings, like the IndexedDB repository', async () => {
    const memory = createMemoryRepository();
    await memory.commit({
      progress: [progressRecord('letter:m')],
      settings: settingsRecord,
      sessionState: sessionStateRecord('2026-12-10#1', '2026-12-10'),
    });
    await memory.putRecording(recordingRecord([1]));
    await memory.resetProgress();
    expect(await memory.loadSnapshot('2026-01-01')).toEqual({
      progress: [],
      attempts: [],
      sessions: [],
      settings: settingsRecord,
      sessionState: null,
    });
    expect(await memory.listRecordingKeys()).toEqual(['ph:m']);
  });

  it('refuses a Blob recording, like the IndexedDB repository', async () => {
    const memory = createMemoryRepository();
    const blob = new Blob([new Uint8Array([1])]);
    await expect(
      memory.putRecording({ ...recordingRecord([]), bytes: blob as unknown as ArrayBuffer }),
    ).rejects.toThrow(TypeError);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/storage/memoryRepository.test.ts`

Expected: FAIL with:
- `Error: Cannot find module '../../src/storage/memoryRepository' imported from …/tests/storage/memoryRepository.test.ts`
- `Tests  no tests`

- [ ] **Step 3: Write `src/storage/memoryRepository.ts`**

```ts
import type { ItemId, LocalDate, SessionId } from '../content/types';
import type { AttemptLog, ItemProgress, SessionRecord, SessionState } from '../engine/types';
import { SCHEMA_VERSION } from './migrations';
import {
  compareAttempts,
  compareStrings,
  isArrayBuffer,
  normalizeSettings,
  type Changeset,
  type DbStatus,
  type MetaRecord,
  type RecordingKey,
  type RecordingRecord,
  type Repository,
  type Settings,
  type StoredSnapshot,
} from './types';

/** What the database holds, as plain data. */
interface StoredState {
  readonly progress: Map<ItemId, ItemProgress>;
  /** Keyed like the attempts store: `${sessionId}|${taskIndex}|${attemptNo}`. */
  readonly attempts: Map<string, AttemptLog>;
  readonly sessions: Map<SessionId, SessionRecord>;
  settings: Settings | undefined;
  sessionState: SessionState | null;
}

function emptyStoredState(): StoredState {
  return {
    progress: new Map(),
    attempts: new Map(),
    sessions: new Map(),
    settings: undefined,
    sessionState: null,
  };
}

function attemptKey(attempt: AttemptLog): string {
  return `${attempt.sessionId}|${String(attempt.taskIndex)}|${String(attempt.attemptNo)}`;
}

/**
 * Writes the changeset into `state` with the semantics of Repository.commit: put per key (the
 * last write wins), `sessionState: null` deletes, a missing field changes nothing. In place, so a
 * commit costs O(changes) however long the attempt log is.
 */
function writeChangeset(state: StoredState, changes: Changeset): void {
  for (const item of changes.progress ?? []) state.progress.set(item.id, item);
  for (const attempt of changes.attempts ?? []) state.attempts.set(attemptKey(attempt), attempt);
  if (changes.session) state.sessions.set(changes.session.id, changes.session);
  if (changes.settings) state.settings = changes.settings;
  if (changes.sessionState !== undefined) state.sessionState = changes.sessionState;
}

/** What loadSnapshot(from) returns for this state, in IndexedDB read order (not copied). */
function snapshotOf(state: StoredState, from: LocalDate): StoredSnapshot {
  return {
    progress: [...state.progress.values()].sort((a, b) => compareStrings(a.id, b.id)),
    attempts: [...state.attempts.values()].filter((a) => a.date >= from).sort(compareAttempts),
    sessions: [...state.sessions.values()].sort((a, b) => compareStrings(a.id, b.id)),
    settings: normalizeSettings(state.settings),
    sessionState: state.sessionState,
  };
}

const OPEN: DbStatus = { kind: 'open', version: SCHEMA_VERSION };

/**
 * In-memory Repository with the IndexedDB repository's behaviour: copies in and out, the same
 * read order, Blob refused. For React tests and the 30-day simulation.
 */
export function createMemoryRepository(): Repository {
  const state = emptyStoredState();
  const recordings = new Map<RecordingKey, RecordingRecord>();
  const meta: MetaRecord = { schemaVersion: SCHEMA_VERSION, createdAt: 0, migratedAt: 0 };
  return {
    getStatus: () => OPEN,
    subscribe: () => () => undefined,
    open: () => Promise.resolve(OPEN),
    loadSnapshot: (from) => Promise.resolve(structuredClone(snapshotOf(state, from))),
    commit(changes) {
      writeChangeset(state, structuredClone(changes));
      return Promise.resolve();
    },
    getRecording: (key) => Promise.resolve(structuredClone(recordings.get(key))),
    putRecording(record) {
      if (!isArrayBuffer(record.bytes)) {
        return Promise.reject(new TypeError('Recording bytes must be an ArrayBuffer'));
      }
      recordings.set(record.key, structuredClone(record));
      return Promise.resolve();
    },
    deleteRecording(key) {
      recordings.delete(key);
      return Promise.resolve();
    },
    listRecordingKeys: () => Promise.resolve([...recordings.keys()].sort(compareStrings)),
    getMeta: () => Promise.resolve({ ...meta }),
    resetProgress() {
      state.progress.clear();
      state.attempts.clear();
      state.sessions.clear();
      state.sessionState = null;
      return Promise.resolve();
    },
    close: () => undefined,
  };
}
```

- [ ] **Step 4: Run the test and the type check**

Run: `npx vitest run tests/storage/memoryRepository.test.ts`

Expected: `Tests  4 passed (4)`.

Run: `npx tsc -b`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add src/storage/memoryRepository.ts tests/storage/memoryRepository.test.ts
git commit -m "feat(storage): add an in-memory repository that matches IndexedDB"
```

---

### Task 31: "Baza danych" row in the parent panel, checked in Chromium and WebKit

**Files:**
- Create: `src/storage/repositoryContext.ts`
- Modify: `src/content/strings.pl.ts`, `src/screens/parent/ParentScreen.tsx`, `src/main.tsx`
- Test: `tests/screens/ParentScreen.test.tsx`, `e2e/start.spec.ts`

`main.tsx` creates the IndexedDB repository and calls `open()` at start, so migrations run before the child taps ▶. The panel reads the status through `useSyncExternalStore`. The e2e assertion proves real IndexedDB, idb and migration v1 in Chromium and WebKit.

`npm run build` type-checks `tests/` too (`tsconfig.app.json` includes them). The e2e red run therefore comes before the unit-test edits, while everything still compiles.

- [ ] **Step 1: Add the e2e assertion**

In `e2e/start.spec.ts`, in the test `parent screen needs a 3 s hold, and "Wróć" returns to Start`, replace:

```ts
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  // The finger that held the lock is still down: no control of the new screen may sit under it.
```

with:

```ts
  await expect(page.getByTestId('parent-screen')).toBeVisible();
  // Real IndexedDB, idb and migration v1 in this engine (the row waits while "otwieranie…").
  await expect(page.getByTestId('db-status')).toHaveText('działa (wersja 1)');
  // The finger that held the lock is still down: no control of the new screen may sit under it.
```

- [ ] **Step 2: Run the e2e test to see it fail**

If something already listens on port 4373, stop it first: Playwright reuses a running server (`reuseExistingServer`).

Run: `npx playwright test e2e/start.spec.ts`

Expected: the test `parent screen needs a 3 s hold, and "Wróć" returns to Start` fails in `[android-tablet]` and in `[ipad]` with `Error: element(s) not found` (`Expect "toHaveText" getByTestId('db-status') with timeout 5000ms`).

- [ ] **Step 3: Write the failing unit tests**

Make four replacements in `tests/screens/ParentScreen.test.tsx`.

(a) Replace:

```tsx
import { fireEvent, render, screen, within } from '@testing-library/react';
```

with:

```tsx
import { act, fireEvent, render, screen, within } from '@testing-library/react';
```

(b) Replace:

```tsx
import { PwaStatusContext, type PwaStatus } from '../../src/pwa/pwaStatus';
```

with:

```tsx
import { PwaStatusContext, type PwaStatus } from '../../src/pwa/pwaStatus';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { RepositoryContext } from '../../src/storage/repositoryContext';
import type { DbStatus, Repository } from '../../src/storage/types';
```

(c) Replace the `renderWith` function:

```tsx
async function renderWith(status: Partial<PwaStatus>, onClose = vi.fn()) {
  const value: PwaStatus = {
    offlineReady: false,
    needRefresh: false,
    applyUpdate: vi.fn(() => Promise.resolve()),
    checkForUpdate: vi.fn(() => Promise.resolve()),
    ...status,
  };
  render(
    <PwaStatusContext.Provider value={value}>
      <ParentScreen onClose={onClose} />
    </PwaStatusContext.Provider>,
  );
  await screen.findByText('tak');
  return { value, onClose };
}
```

with this version and the new helper below it:

```tsx
async function renderWith(
  status: Partial<PwaStatus>,
  onClose = vi.fn(),
  repository: Repository | null = null,
) {
  const value: PwaStatus = {
    offlineReady: false,
    needRefresh: false,
    applyUpdate: vi.fn(() => Promise.resolve()),
    checkForUpdate: vi.fn(() => Promise.resolve()),
    ...status,
  };
  render(
    <RepositoryContext.Provider value={repository}>
      <PwaStatusContext.Provider value={value}>
        <ParentScreen onClose={onClose} />
      </PwaStatusContext.Provider>
    </RepositoryContext.Provider>,
  );
  await screen.findByText('tak');
  return { value, onClose };
}

/** A memory repository whose status the test sets. */
function repositoryWithStatus(initial: DbStatus) {
  let status = initial;
  const listeners = new Set<() => void>();
  const repository: Repository = {
    ...createMemoryRepository(),
    getStatus: () => status,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  function setStatus(next: DbStatus) {
    act(() => {
      status = next;
      for (const listener of listeners) listener();
    });
  }
  return { repository, setStatus };
}
```

(d) Insert the `database row` tests before the `offline row` block. Replace:

```tsx
  describe('offline row', () => {
```

with:

```tsx
  describe('database row', () => {
    it('says "otwieranie…" while no repository is provided', async () => {
      await renderWith({});
      expect(within(rowOf('Baza danych')).getByTestId('db-status')).toHaveTextContent(
        'otwieranie…',
      );
    });

    it('shows the open database with its schema version', async () => {
      await renderWith({}, vi.fn(), createMemoryRepository());
      expect(screen.getByTestId('db-status')).toHaveTextContent('działa (wersja 1)');
    });

    it('follows the status: blocked by another window, then open', async () => {
      const { repository, setStatus } = repositoryWithStatus({ kind: 'blocked' });
      await renderWith({}, vi.fn(), repository);
      expect(screen.getByTestId('db-status')).toHaveTextContent(
        'czeka – zamknij inne okna aplikacji',
      );
      setStatus({ kind: 'open', version: 2 });
      expect(screen.getByTestId('db-status')).toHaveTextContent('działa (wersja 2)');
    });

    it('names the error when the database is unavailable', async () => {
      const { repository } = repositoryWithStatus({
        kind: 'unavailable',
        error: 'QuotaExceededError',
      });
      await renderWith({}, vi.fn(), repository);
      expect(screen.getByTestId('db-status')).toHaveTextContent(
        'niedostępna (QuotaExceededError) – postęp nie jest zapisywany',
      );
    });

    it('asks to restart when a newer version took over the database', async () => {
      const { repository } = repositoryWithStatus({ kind: 'outdated' });
      await renderWith({}, vi.fn(), repository);
      expect(screen.getByTestId('db-status')).toHaveTextContent(
        'nowsza wersja w innym oknie – zamknij aplikację i uruchom ją ponownie',
      );
    });
  });

  describe('offline row', () => {
```

- [ ] **Step 4: Run the unit tests to see them fail**

Run: `npx vitest run tests/screens/ParentScreen.test.tsx`

Expected: FAIL with `Error: Failed to resolve import "../../src/storage/repositoryContext" from "tests/screens/ParentScreen.test.tsx". Does the file exist?`

- [ ] **Step 5: Write the context, the strings, the row and the start-up code**

Create `src/storage/repositoryContext.ts`:

```ts
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { DbStatus, DbStatusSource, Repository } from './types';

const OPENING: DbStatus = { kind: 'opening' };
const NO_REPOSITORY: DbStatusSource = {
  getStatus: () => OPENING,
  subscribe: () => () => undefined,
};

/** The app's repository, provided once in main.tsx. Tests may leave it out. */
export const RepositoryContext = createContext<Repository | null>(null);

/** The database status for the parent panel; re-renders when it changes. */
export function useDbStatus(): DbStatus {
  const source = useContext(RepositoryContext) ?? NO_REPOSITORY;
  return useSyncExternalStore(source.subscribe, source.getStatus);
}
```

In `src/content/strings.pl.ts` (object `parent`), replace:

```ts
    storageUsage: 'Zajęte miejsce',
```

with:

```ts
    storageUsage: 'Zajęte miejsce',
    database: 'Baza danych',
    databaseStates: {
      opening: 'otwieranie…',
      open: (version: number) => `działa (wersja ${version})`,
      blocked: 'czeka – zamknij inne okna aplikacji',
      outdated: 'nowsza wersja w innym oknie – zamknij aplikację i uruchom ją ponownie',
      unavailable: (error: string) => `niedostępna (${error}) – postęp nie jest zapisywany`,
    },
```

Replace the whole of `src/screens/parent/ParentScreen.tsx` with:

```tsx
import { useEffect, useState } from 'react';
import { unlockAudio, useAudioState } from '../../audio/audioContext';
import { playChime } from '../../audio/chime';
import { strings } from '../../content/strings.pl';
import { getDisplayMode } from '../../platform/display';
import { detectPlatform } from '../../platform/platform';
import { getStorageInfo, type StorageInfo } from '../../platform/storage';
import { usePwaStatus } from '../../pwa/pwaStatus';
import { useDbStatus } from '../../storage/repositoryContext';
import type { DbStatus } from '../../storage/types';
import styles from './ParentScreen.module.css';

const s = strings.parent;

/** Polish number format and unit from the locale data, e.g. "0,5 MB", "10 240,5 MB". */
const megabytes = new Intl.NumberFormat('pl-PL', {
  style: 'unit',
  unit: 'megabyte',
  maximumFractionDigits: 1,
});

function formatMegabytes(bytes: number | null): string {
  return bytes === null ? s.unknown : megabytes.format(bytes / 1024 / 1024);
}

function yesNoUnknown(value: boolean | null): string {
  if (value === null) return s.unknown;
  return value ? s.yes : s.no;
}

function describeDb(status: DbStatus): string {
  switch (status.kind) {
    case 'opening':
      return s.databaseStates.opening;
    case 'open':
      return s.databaseStates.open(status.version);
    case 'blocked':
      return s.databaseStates.blocked;
    case 'outdated':
      return s.databaseStates.outdated;
    case 'unavailable':
      return s.databaseStates.unavailable(status.error);
  }
}

interface ParentScreenProps {
  onClose: () => void;
}

/** Etap 1 placeholder of the parent panel: device diagnostics + install help + app update. */
export function ParentScreen({ onClose }: ParentScreenProps) {
  const pwa = usePwaStatus();
  const { checkForUpdate } = pwa;
  const audioState = useAudioState();
  const dbStatus = useDbStatus();
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const controlled =
    typeof navigator !== 'undefined' && navigator.serviceWorker?.controller != null;
  // Both are missing on non-secure origins (http://192.168…) and in iPadOS Lockdown Mode:
  // the app can never open offline there, so reopening it would not help.
  const offlineSupported = 'serviceWorker' in navigator && typeof caches !== 'undefined';
  let offlineStatus: string = s.offlineOff;
  if (!offlineSupported) offlineStatus = s.offlineUnsupported;
  else if (controlled || pwa.offlineReady) offlineStatus = s.offlineOn;
  const platform = detectPlatform();
  const displayMode = getDisplayMode();

  useEffect(() => {
    let alive = true;
    void getStorageInfo().then((info) => {
      if (alive) setStorage(info);
    });
    return () => {
      alive = false;
    };
  }, []);

  // An installed iOS app resumes from the background without a navigation, so the browser
  // never checks for a new service worker on its own: do it whenever the parent opens this panel.
  useEffect(() => {
    void checkForUpdate();
  }, [checkForUpdate]);

  // [label, value, data-testid of the value]
  const rows: Array<[string, string, string?]> = [
    [s.version, `${__APP_VERSION__} (${__BUILD_SHA__}, ${__BUILD_DATE__.slice(0, 10)})`],
    [s.platform, s.platformNames[platform]],
    [s.displayMode, s.displayModes[displayMode]],
    [s.offline, offlineStatus],
    [s.update, pwa.needRefresh ? s.updateAvailable : s.upToDate],
    [s.storage, yesNoUnknown(storage?.persisted ?? null)],
    [
      s.storageUsage,
      `${formatMegabytes(storage?.usageBytes ?? null)} / ${formatMegabytes(storage?.quotaBytes ?? null)}`,
    ],
    [s.database, describeDb(dbStatus), 'db-status'],
    [s.audio, s.audioStates[audioState]],
    [s.wakeLock, 'wakeLock' in navigator ? s.supported : s.notSupported],
    [s.screen, `${window.innerWidth} × ${window.innerHeight}`],
  ];

  return (
    <main className={styles.screen} data-testid="parent-screen">
      <header className={styles.header}>
        <h1>{s.title}</h1>
        <button type="button" className={styles.button} onClick={onClose}>
          {s.back}
        </button>
      </header>
      <div className={styles.columns}>
        <section>
          <h2>{s.diagnosticsTitle}</h2>
          <dl className={styles.list}>
            {rows.map(([label, value, testId]) => (
              <div key={label} className={styles.row}>
                <dt>{label}</dt>
                <dd data-testid={testId}>{value}</dd>
              </div>
            ))}
          </dl>
          {platform === 'ios' && displayMode === 'browser' && (
            <p className={styles.warning} role="note" data-testid="ios-browser-warning">
              {s.iosBrowserWarning}
            </p>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              onClick={() => {
                void unlockAudio().then(() => playChime());
              }}
            >
              {s.testSound}
            </button>
            {pwa.needRefresh ? (
              <button
                type="button"
                className={styles.primary}
                onClick={() => void pwa.applyUpdate()}
              >
                {s.installUpdate}
              </button>
            ) : (
              <button
                type="button"
                className={styles.button}
                onClick={() => void pwa.checkForUpdate()}
              >
                {s.checkUpdate}
              </button>
            )}
          </div>
        </section>
        <section>
          <h2>{s.installTitle}</h2>
          <ul className={styles.steps}>
            {s.installSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
```

Replace the whole of `src/main.tsx` with:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app/fonts.css';
import './app/global.css';
import { App } from './app/App';
import { installAudioAutoResume } from './audio/audioContext';
import { installGestureGuards } from './platform/gestures';
import { PwaProvider } from './pwa/PwaProvider';
import { createIdbRepository } from './storage/idbRepository';
import { RepositoryContext } from './storage/repositoryContext';

installGestureGuards(document);
installAudioAutoResume(document);

// Opened at start, so migrations run before the child taps ▶ (CLAUDE.md: version change at start).
const repository = createIdbRepository();
void repository.open();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <RepositoryContext.Provider value={repository}>
      <PwaProvider>
        <App />
      </PwaProvider>
    </RepositoryContext.Provider>
  </StrictMode>,
);
```

- [ ] **Step 6: Run the unit tests, the type check and the linter**

Run: `npx vitest run tests/screens/ParentScreen.test.tsx`

Expected: `Tests  14 passed (14)`.

Run: `npx tsc -b && npx eslint src/storage src/screens/parent src/main.tsx src/content/strings.pl.ts tests/screens e2e`

Expected: no output, exit code 0.

- [ ] **Step 7: Run the e2e tests and the size budget**

Run: `npx playwright test e2e/start.spec.ts`

Expected: `13 passed` and `1 skipped`. The skipped test is the existing Chromium-only raw-touch test in `[ipad]`. The parent-screen test passes in `[android-tablet]` and `[ipad]`.

Run: `npm run build && npm run check:size`

Expected: a line `… KB total gzip, whole package without audio (limit 500 KB)` and exit code 0. The replay of this plan measured `298.3 KB` (Tasks 32–35 add no app code, so Task 36 shows the same line); the Etap 1 baseline was `295.4 KB`.

- [ ] **Step 8: Commit**

```bash
git add src/storage/repositoryContext.ts src/content/strings.pl.ts src/screens/parent/ParentScreen.tsx src/main.tsx tests/screens/ParentScreen.test.tsx e2e/start.spec.ts
git commit -m "feat(parent): show the database status in the parent panel"
```

---

### Task 32: Seeded child model and engine-independent rule checks

**Files:**
- Create: `tests/simulation/childModel.ts`, `tests/simulation/checks.ts`
- Test: `tests/simulation/checks.test.ts`

`childModel.ts` answers a task like a child who is right with probability `p` on each attempt:
- attempt 1 is right with probability `p`; otherwise attempt 2 is right with probability `p`;
- a wrong choice is uniform among the shown options that are not right;
- ungraded tasks get no attempts.

`checks.ts` re-derives every rule from the task, the progress and the attempt log. It imports no engine function, only engine types and Part A's `decodingViolations`, and reads its thresholds from `EngineParams`, with two exceptions written as literals so that a check never shares the engine's own parameter: `GATE_FREE_LETTERS = 3` (decision 34) and `MAX_SAME_POSITION_IN_ROW = 2` (decision 33). So the gate check does not follow a change of `unlock.bootstrapLetters`: `checks.test.ts` hands it `bootstrapLetters: 9` and it still reports the steps after the 3rd letter. The checks:

| Function | Rule |
|---|---|
| `displayViolations` | 13.4 with G1/G2 (`decodingViolations`), G3 (no `cue` word on screen), and every shown string listed in `task.display` |
| `taskShapeViolations` | G15 appearances and gaps (the ending task may be one appearance over the cap and needs only 1 task between, decision 37); duplicate options; two new-today options; the right answer at one position in more than 2 tasks in a row (G13, decision 33); the same target twice in a row; easy warm-up, easy and ending tasks; E7 pictures, stems and `pictureConflicts` (G13, G14) |
| `gateViolations` | D5/G6 unlock from the attempt log: last `unlock.window` first attempts, `unlock.minAccuracy`, `unlock.minCorrectDays`; the first 3 letters are not checked (decision 34); continuations are never gated; parent-known items without enough first attempts are exempt |
| `brakeViolations` | no new material with more than `brake.maxBox0Items` answered items in box 0 |
| `weakDayViolations` | UWAGI 60% rule: no new material after `weakDay.minAnswers` graded answers with accuracy below `weakDay.minAccuracy` (E0 and ungraded do not count) |
| `createLeitnerWatch` | G5 from the `boxChanged` events: one rise a day, by `leitner.up`, only on the first graded answer of the day and only on a scheduled task; never below the start-of-day box minus `leitner.down` |

- [ ] **Step 1: Write the failing test**

Create `tests/simulation/checks.test.ts`:

```ts
// @vitest-environment node
// Each check must catch what it is for: otherwise "0 violations" in the simulation proves nothing.
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { DEFAULT_ENGINE_PARAMS as params } from '../../src/engine/params';
import type {
  AttemptLog,
  Box,
  E1Task,
  E2Task,
  E7Task,
  EngineParams,
  ItemId,
  ItemProgress,
  LetterId,
  LocalDate,
  ProgressMap,
  Task,
  TaskOption,
  WordId,
} from '../../src/engine/types';
import {
  brakeViolations,
  createLeitnerWatch,
  displayViolations,
  gateViolations,
  taskShapeViolations,
  weakDayViolations,
} from './checks';

const index = indexContent(curriculum);
const TODAY: LocalDate = '2027-01-20';

function record(id: ItemId, extra: Partial<ItemProgress> = {}): ItemProgress {
  return {
    id,
    kind: id.startsWith('syl:') ? 'syllable' : 'letter',
    box: 1,
    dueDate: TODAY,
    introducedAt: '2027-01-04',
    introducedBy: 'engine',
    correctDays: [],
    recent: [],
    gradedCount: 1,
    day: null,
    masteredAt: null,
    ...extra,
  };
}

function progressOf(...ids: ItemId[]): ProgressMap {
  return Object.fromEntries(ids.map((id) => [id, record(id)]));
}

/** An E2 "find the letter" task; options are [item, text] pairs, the first one is right. */
function e2(
  taskIndex: number,
  target: LetterId,
  options: [ItemId, string][],
  extra: Partial<E2Task> = {},
): E2Task {
  return {
    id: `s#${String(taskIndex)}`,
    index: taskIndex,
    exercise: 'E2_FIND_LETTER',
    target,
    graded: true,
    isNew: false,
    introduces: null,
    step: null,
    scheduled: true,
    source: 'review',
    prompt: [],
    requiredAudio: [],
    display: options.map(([, text]) => text),
    options: options.map(([item, text]) => ({ item, text, image: null, audio: null })),
    correctIndex: 0,
    ...extra,
  };
}

function e1(letter: LetterId, glyph: string): E1Task {
  return {
    id: 's#0',
    index: 0,
    exercise: 'E1_INTRO_LETTER',
    target: letter,
    graded: false,
    isNew: true,
    introduces: letter,
    step: null,
    scheduled: true,
    source: 'new',
    prompt: [],
    requiredAudio: [],
    display: [glyph],
    letter,
    glyph,
    cueWord: null,
    image: null,
    touches: 3,
  };
}

function shape(task: Task, previous: Task[] = [], progress: ProgressMap = {}) {
  return taskShapeViolations(task, { index, params, today: TODAY, progress, previous });
}

function firstAttempt(target: ItemId, date: LocalDate, correct: boolean): AttemptLog {
  return {
    at: Date.parse(`${date}T09:00:00Z`),
    date,
    sessionId: `${date}#1`,
    taskIndex: 0,
    exercise: 'E2_FIND_LETTER',
    target,
    expected: null,
    chosen: target,
    options: [target],
    correct,
    attemptNo: 1,
    hintUsed: false,
    responseMs: 3000,
    scheduled: true,
  };
}

describe('displayViolations (13.4, G1, G2, G3)', () => {
  it('accepts texts made of introduced letters', () => {
    const task = e2(1, 'letter:m', [
      ['letter:m', 'M'],
      ['letter:a', 'A'],
    ]);
    expect(displayViolations(task, index, progressOf('letter:a', 'letter:m'))).toEqual([]);
  });

  it('flags a letter the child has not met', () => {
    const task = e2(1, 'letter:a', [
      ['letter:a', 'A'],
      ['letter:m', 'M'],
    ]);
    expect(displayViolations(task, index, progressOf('letter:a'))).toEqual([
      '13.4 E2_FIND_LETTER: "M": grapheme M is not known yet',
    ]);
  });

  it('lets an E1 task show the letter it introduces', () => {
    expect(displayViolations(e1('letter:m', 'M'), index, progressOf('letter:a'))).toEqual([]);
  });

  it('flags digraphs and the soft I even when every letter is known', () => {
    const all = progressOf(...index.content.letters.map((letter) => letter.id));
    const task = e2(1, 'letter:a', [['letter:a', 'A']], { display: ['A', 'SZAFA', 'PIES'] });
    const found = displayViolations(task, index, all);
    expect(found).toContain('13.4 E2_FIND_LETTER: "SZAFA": grapheme SZ is not known yet');
    expect(found).toContain(
      '13.4 E2_FIND_LETTER: "PIES": G2: consonant + I + vowel (I only softens)',
    );
  });

  it('flags a cue word on screen (G3) and a shown text missing from display', () => {
    const cue = index.content.words.find((word) => word.role === 'cue');
    if (!cue) throw new Error('the curriculum has no cue word');
    const task = e2(1, 'letter:a', [['letter:a', 'A']], { display: [cue.text] });
    expect(displayViolations(task, index, progressOf('letter:a'))).toEqual(
      expect.arrayContaining([
        '13.4 E2_FIND_LETTER: "A" is shown but missing from display',
        `G3 E2_FIND_LETTER: "${cue.text}" is not a letter, syllable or reading word`,
      ]),
    );
  });
});

describe('taskShapeViolations (G15, options)', () => {
  const ma: [ItemId, string][] = [
    ['letter:m', 'M'],
    ['letter:a', 'A'],
  ];
  const am: [ItemId, string][] = [
    ['letter:a', 'A'],
    ['letter:m', 'M'],
  ];

  it('accepts a review after other tasks', () => {
    const earlier = [e2(0, 'letter:a', ma, { correctIndex: 1 })];
    expect(shape(e2(1, 'letter:m', ma), earlier)).toEqual([]);
  });

  it('flags duplicate options and the same target twice in a row', () => {
    const task = e2(1, 'letter:m', [
      ['letter:m', 'M'],
      ['letter:m', 'M'],
    ]);
    const found = shape(task, [e2(0, 'letter:m', am, { correctIndex: 1 })]);
    expect(found).toContain('duplicate options letter:m,letter:m');
    expect(found).toContain('letter:m twice in a row');
  });

  it('flags a 4th appearance and a too small gap', () => {
    const other = (i: number) => e2(i, 'letter:a', am);
    const earlier = [e2(0, 'letter:m', ma), other(1), other(2), e2(3, 'letter:m', ma)];
    earlier.push(other(4), e2(5, 'letter:m', ma), other(6));
    const found = shape(e2(7, 'letter:m', am, { correctIndex: 1 }), earlier);
    expect(found).toContain('G15 letter:m: appearance 4 (max 3)');
    expect(found).toContain('G15 letter:m: only 1 tasks between');
  });

  it('flags the right answer at one position 3 times in a row and a warm-up that is not easy', () => {
    const task = e2(
      2,
      'letter:m',
      [
        ['letter:m', 'M'],
        ['letter:a', 'A'],
        ['letter:u', 'U'],
      ],
      { source: 'warmup' },
    );
    const ua: [ItemId, string][] = [
      ['letter:u', 'U'],
      ['letter:a', 'A'],
    ];
    // twice in a row at one position is allowed (decision 33)
    const twice = shape(task, [e2(0, 'letter:a', ua, { correctIndex: 1 }), e2(1, 'letter:u', ua)]);
    expect(twice.filter((v) => v.startsWith('correct answer'))).toEqual([]);
    const third = shape(task, [e2(0, 'letter:a', am), e2(1, 'letter:u', ua)]);
    expect(third).toContain('correct answer at position 0 3 times in a row');
    expect(third).toContain('warmup task is not easy: letter:m,letter:a,letter:u');
  });

  it('allows the ending task one appearance over the cap and 1 task between (decision 37)', () => {
    const other = (i: number) => e2(i, 'letter:a', am);
    const earlier = [e2(0, 'letter:m', ma), other(1), other(2), e2(3, 'letter:m', ma)];
    earlier.push(other(4), other(5), e2(6, 'letter:m', ma), other(7));
    const ending = e2(8, 'letter:m', am, { correctIndex: 1, source: 'ending' });
    expect(shape(ending, earlier)).toEqual([]);
    expect(shape({ ...ending, source: 'review' }, earlier)).toEqual([
      'G15 letter:m: appearance 4 (max 3)',
      'G15 letter:m: only 1 tasks between',
    ]);
  });

  it('flags two pictures of a conflict in one E7 task (G14)', () => {
    const word = (id: WordId): TaskOption => ({ item: id, text: null, image: null, audio: null });
    const task: E7Task = {
      id: 's#0',
      index: 0,
      exercise: 'E7_READ_MATCH',
      target: 'word:ryba',
      graded: true,
      isNew: false,
      introduces: null,
      step: null,
      scheduled: true,
      source: 'review',
      prompt: [],
      requiredAudio: [],
      display: ['RYBA'],
      text: 'RYBA',
      options: [word('word:ryba'), word('word:rekiny'), word('word:robaki')],
      correctIndex: 0,
      hint: [],
      reward: ['word:ryba'],
    };
    expect(shape(task)).toEqual(['G14 E7 picture conflict: word:ryba,word:rekiny']);
  });
});

describe('gateViolations (D5/G6 from the attempt log)', () => {
  const vowels = progressOf('letter:a', 'letter:u', 'letter:i');
  const fiveRight = (id: ItemId, days: LocalDate[]): AttemptLog[] =>
    [0, 1, 2, 3, 4].map((n) => firstAttempt(id, days[n % days.length] ?? TODAY, true));

  it('passes when every item of the level has >= 4 of its last 5 right on 2 days', () => {
    const history = ['letter:a', 'letter:u', 'letter:i'].flatMap((id) =>
      fiveRight(id as ItemId, ['2027-01-18', '2027-01-19']),
    );
    expect(gateViolations(index, params, vowels, history)).toEqual([]);
  });

  it('flags an item right on one day only, or with too few first attempts', () => {
    const history = [
      ...fiveRight('letter:a', ['2027-01-18', '2027-01-19']),
      ...fiveRight('letter:u', ['2027-01-19']),
      ...fiveRight('letter:i', ['2027-01-18', '2027-01-19']).slice(0, 4),
    ];
    const found = gateViolations(index, params, vowels, history);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatch(/letter:u has 5\/5 right on 1 day/);
    expect(found[1]).toMatch(/letter:i has 4\/4 right on 2 day/);
  });

  it('lets the first 3 letters in (bootstrap) and never gates a continuation', () => {
    expect(gateViolations(index, params, progressOf('letter:a', 'letter:u'), [])).toEqual([]);
    const gateFree: EngineParams = { ...params, unlock: { ...params.unlock, bootstrapLetters: 9 } };
    expect(gateViolations(index, gateFree, vowels, [])).toHaveLength(3);
    const vowelsAndMa = progressOf(
      ...index.content.letters.filter((letter) => letter.vowel).map((letter) => letter.id),
      'letter:m',
      'syl:ma',
    );
    expect(gateViolations(index, params, vowelsAndMa, [])).toEqual([]);
  });
});

describe('weakDayViolations and brakeViolations', () => {
  it('flags new material after >= 5 answers with < 60% right; E0 and ungraded do not count', () => {
    const answers = [
      { exercise: 'E2_FIND_LETTER' as const, answer: 'correct' as const },
      { exercise: 'E2_FIND_LETTER' as const, answer: 'wrong' as const },
      { exercise: 'E3_FIRST_LETTER' as const, answer: 'secondTry' as const },
      { exercise: 'E2_FIND_LETTER' as const, answer: 'correct' as const },
      { exercise: 'E0_FIRST_SOUND_PIC' as const, answer: 'wrong' as const },
      { exercise: 'E1_INTRO_LETTER' as const, answer: 'ungraded' as const },
    ];
    expect(weakDayViolations(answers, params)).toEqual([]);
    const fifth = { exercise: 'E2_FIND_LETTER' as const, answer: 'hinted' as const };
    expect(weakDayViolations([...answers, fifth], params)).toEqual([
      'weak day: new material after 2/5 right',
    ]);
  });

  it('flags new material with more than 2 answered items in box 0', () => {
    const zero = (id: ItemId, gradedCount: number) => record(id, { box: 0, gradedCount });
    const three: ProgressMap = {
      'letter:a': zero('letter:a', 1),
      'letter:u': zero('letter:u', 2),
      'letter:i': zero('letter:i', 1),
    };
    expect(brakeViolations(three, params)).toEqual([
      'brake: new material with 3 answered items in box 0',
    ]);
    expect(brakeViolations({ ...three, 'letter:i': zero('letter:i', 0) }, params)).toEqual([]);
  });
});

describe('createLeitnerWatch (G5)', () => {
  const task = e2(0, 'letter:m', [
    ['letter:m', 'M'],
    ['letter:a', 'A'],
  ]);
  const changed = (from: Box, to: Box) => [
    { type: 'boxChanged' as const, item: task.target, from, to },
  ];

  it('accepts one rise on the first answer of the day and a drop of at most 2 later', () => {
    const watch = createLeitnerWatch(params);
    expect(watch.check(task, 'correct', changed(3, 4), TODAY)).toEqual([]);
    expect(watch.check({ ...task, index: 3 }, 'wrong', changed(4, 1), TODAY)).toEqual([]);
    expect(watch.check({ ...task, index: 6 }, 'correct', [], TODAY)).toEqual([]);
  });

  it('flags a rise on a later answer and a drop of more than 2 from the start of the day', () => {
    const watch = createLeitnerWatch(params);
    expect(watch.check(task, 'secondTry', [], TODAY)).toEqual([]);
    expect(watch.check({ ...task, index: 3 }, 'correct', changed(4, 5), TODAY)).toEqual([
      `G5 letter:m@${TODAY} rose on a later answer of the day`,
    ]);
    expect(watch.check({ ...task, index: 6 }, 'wrong', changed(5, 1), TODAY)).toEqual([
      `G5 letter:m@${TODAY} dropped from 4 to 1`,
    ]);
  });

  it('flags a rise on an unscheduled task and a rise by more than 1', () => {
    const watch = createLeitnerWatch(params);
    expect(watch.check({ ...task, scheduled: false }, 'correct', changed(1, 3), TODAY)).toEqual([
      `G5 letter:m@${TODAY} rose on an unscheduled task`,
      `G5 letter:m@${TODAY} rose by 2`,
    ]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/simulation/checks.test.ts`

Expected: FAIL with:
- `Error: Cannot find module './checks' imported from …/tests/simulation/checks.test.ts`
- `Tests  no tests`

- [ ] **Step 3: Write the child model and the checks**

Create `tests/simulation/childModel.ts`:

```ts
import type {
  AttemptLog,
  ContentIndex,
  EpochMs,
  ItemId,
  LocalDate,
  Rng,
  SessionId,
  Task,
  TaskAnswer,
  WordId,
} from '../../src/engine/types';

/** Milliseconds the simulated child needs per attempt. */
export const RESPONSE_MS = 3000;

export function isWordId(id: ItemId): id is WordId {
  return id.startsWith('word:');
}

/** Items of the task's single-choice question, in screen order ([] for E1, E6, demo-only E4). */
export function choiceItems(task: Task): ItemId[] {
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
    case 'E6_BUILD_WORD':
      return [];
    case 'E4_BLEND':
      return task.question ? task.question.options.map((option) => option.item) : [];
    default:
      return task.options.map((option) => option.item);
  }
}

/** Position of the right answer among choiceItems(task); null when there is no question. */
export function correctChoiceIndex(task: Task): number | null {
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
    case 'E6_BUILD_WORD':
      return null;
    case 'E4_BLEND':
      return task.question ? task.question.correctIndex : null;
    default:
      return task.correctIndex;
  }
}

export interface ChildContext {
  index: ContentIndex;
  sessionId: SessionId;
  date: LocalDate;
  /** When the task appeared. */
  at: EpochMs;
}

export interface ChildAnswer {
  answer: TaskAnswer;
  attempts: AttemptLog[];
}

/**
 * The simulated child (R3 engine design §12): attempt 1 is right with probability p; after a wrong
 * attempt 1, attempt 2 is right with probability p. No hints. A wrong choice is uniform among the
 * other choices; in E6 the slot expects the word's first part and a wrong tap is another tile.
 */
export function answerAsChild(task: Task, p: number, rng: Rng, ctx: ChildContext): ChildAnswer {
  if (!task.graded) return { answer: 'ungraded', attempts: [] };
  const word = task.exercise === 'E6_BUILD_WORD' && isWordId(task.target) ? task.target : null;
  const expected = word === null ? null : (ctx.index.words.get(word)?.parts[0] ?? null);
  const shown =
    task.exercise === 'E6_BUILD_WORD' ? task.tiles.map((tile) => tile.item) : choiceItems(task);
  const right = expected ?? task.target;
  const wrong = shown.filter((item) => item !== right);

  const attempt = (attemptNo: 1 | 2, correct: boolean): AttemptLog => ({
    at: ctx.at + attemptNo * RESPONSE_MS,
    date: ctx.date,
    sessionId: ctx.sessionId,
    taskIndex: task.index,
    exercise: task.exercise,
    target: task.target,
    expected,
    chosen: correct || wrong.length === 0 ? right : (wrong[rng.int(wrong.length)] ?? right),
    options: shown,
    correct,
    attemptNo,
    hintUsed: false,
    responseMs: RESPONSE_MS,
    scheduled: task.scheduled,
  });

  if (rng.next() < p) return { answer: 'correct', attempts: [attempt(1, true)] };
  const first = attempt(1, false);
  const secondRight = rng.next() < p;
  return {
    answer: secondRight ? 'secondTry' : 'wrong',
    attempts: [first, attempt(2, secondRight)],
  };
}
```

Create `tests/simulation/checks.ts`:

```ts
/**
 * Independent checks of the engine's output for the simulation and the 13.4 property test.
 * They re-derive every rule from the content and the attempt log; they never call engine
 * functions, so an engine bug cannot hide behind the same bug in its own helper.
 */
import { decodingViolations } from '../../src/content/graphemes';
import type {
  AttemptLog,
  Box,
  ContentIndex,
  EngineEvent,
  EngineParams,
  ExerciseId,
  ItemId,
  LevelId,
  LocalDate,
  ProgressMap,
  StepDef,
  StepId,
  Task,
  TaskAnswer,
  TaskOption,
} from '../../src/engine/types';
import { choiceItems, correctChoiceIndex, isWordId } from './childModel';

/**
 * Rules as this plan declares them, written here as literals so that a check never shares the
 * engine's own parameter: the gate is not checked before the 3rd letter (decision 34), and one
 * correct position is used in at most 2 tasks in a row (decision 33).
 */
export const GATE_FREE_LETTERS = 3;
export const MAX_SAME_POSITION_IN_ROW = 2;

/** Glyphs of the letters the child has been introduced to (by the program or the parent). */
export function introducedGlyphSet(index: ContentIndex, progress: ProgressMap): Set<string> {
  const glyphs = new Set<string>();
  for (const letter of index.content.letters) {
    if (progress[letter.id]) glyphs.add(letter.glyph);
  }
  return glyphs;
}

const displayableCache = new WeakMap<ContentIndex, ReadonlySet<string>>();

/** G3: letters, syllables and reading words may be shown; cue words never. */
function displayableTexts(index: ContentIndex): ReadonlySet<string> {
  let texts = displayableCache.get(index);
  if (!texts) {
    texts = new Set([
      ...index.content.letters.map((letter) => letter.glyph),
      ...index.content.syllables.map((syllable) => syllable.text),
      ...index.content.words.filter((word) => word.role === 'reading').map((word) => word.text),
    ]);
    displayableCache.set(index, texts);
  }
  return texts;
}

function textsOf(options: readonly TaskOption[]): string[] {
  return options.flatMap((option) => (option.text === null ? [] : [option.text]));
}

/** Every text the task's fields put on screen, read from the fields (not from task.display). */
export function shownTexts(task: Task): string[] {
  switch (task.exercise) {
    case 'E1_INTRO_LETTER':
      return [task.glyph];
    case 'E4_BLEND':
      return [...textsOf(task.parts), ...textsOf(task.question?.options ?? [])];
    case 'E6_BUILD_WORD':
      return textsOf(task.tiles);
    case 'E7_READ_MATCH':
      return [task.text, ...textsOf(task.options)];
    default:
      return textsOf(task.options);
  }
}

/**
 * 13.4 with G1, G2 and G3: every string shown is a letter, syllable or reading word, lists in
 * task.display, and is decodable with the introduced letters (plus the letter an E1 introduces).
 * `progress` is the progress when the task was planned.
 */
export function displayViolations(
  task: Task,
  index: ContentIndex,
  progress: ProgressMap,
): string[] {
  const known = introducedGlyphSet(index, progress);
  if (task.exercise === 'E1_INTRO_LETTER') known.add(task.glyph);
  const violations: string[] = [];
  for (const text of shownTexts(task)) {
    if (!task.display.includes(text)) {
      violations.push(`13.4 ${task.exercise}: "${text}" is shown but missing from display`);
    }
  }
  for (const text of task.display) {
    if (!displayableTexts(index).has(text)) {
      violations.push(`G3 ${task.exercise}: "${text}" is not a letter, syllable or reading word`);
    }
    for (const reason of decodingViolations(text, known)) {
      violations.push(`13.4 ${task.exercise}: "${text}": ${reason}`);
    }
  }
  return violations;
}

export interface ShapeContext {
  index: ContentIndex;
  params: EngineParams;
  today: LocalDate;
  /** Progress when the task was planned. */
  progress: ProgressMap;
  /** Tasks planned earlier in the same session, in order. */
  previous: readonly Task[];
}

/** R3 §12 task invariants: G15 repetition, options (§4/§5.3), easy tasks, E7 pictures (G13). */
export function taskShapeViolations(task: Task, ctx: ShapeContext): string[] {
  const { params, previous } = ctx;
  const violations: string[] = [];
  const newToday = (item: ItemId): boolean => {
    const record = ctx.progress[item];
    return (
      item === task.introduces ||
      (record !== undefined &&
        record.introducedBy === 'engine' &&
        record.introducedAt === ctx.today)
    );
  };

  const same = previous.filter((other) => other.target === task.target);
  // the ending task may be one appearance over the cap and needs only 1 task between (decision 37)
  const ending = task.source === 'ending';
  const max =
    (newToday(task.target) || task.introduces !== null
      ? params.session.maxAppearancesNew
      : params.session.maxAppearances) + (ending ? 1 : 0);
  if (same.length + 1 > max) {
    violations.push(
      `G15 ${task.target}: appearance ${String(same.length + 1)} (max ${String(max)})`,
    );
  }
  const last = same.at(-1);
  if (last && task.index - last.index - 1 < (ending ? 1 : params.session.minGap)) {
    violations.push(
      `G15 ${task.target}: only ${String(task.index - last.index - 1)} tasks between`,
    );
  }

  const items = choiceItems(task);
  if (new Set(items).size !== items.length) violations.push(`duplicate options ${items.join(',')}`);
  const newOptions = items.filter(newToday).length;
  if (newOptions > 1 && task.exercise !== 'E0_FIRST_SOUND_PIC') {
    violations.push(`two new-today options ${items.join(',')}`);
  }
  const position = correctChoiceIndex(task);
  const run = previous.slice(-MAX_SAME_POSITION_IN_ROW);
  if (
    position !== null &&
    run.length === MAX_SAME_POSITION_IN_ROW &&
    run.every((other) => correctChoiceIndex(other) === position)
  ) {
    violations.push(
      `correct answer at position ${String(position)} ${String(run.length + 1)} times in a row`,
    );
  }
  if (previous.at(-1)?.target === task.target) violations.push(`${task.target} twice in a row`);
  if (
    (task.source === 'warmup' || task.source === 'easy' || task.source === 'ending') &&
    (items.length > params.options.easy ||
      items.some((item) => item !== task.target && newToday(item)))
  ) {
    violations.push(`${task.source} task is not easy: ${items.join(',')}`);
  }
  if (task.exercise === 'E7_READ_MATCH') {
    const words = items.flatMap((item) => {
      const word = isWordId(item) ? ctx.index.words.get(item) : undefined;
      return word ? [word] : [];
    });
    if (new Set(words.map((word) => word.image)).size !== items.length) {
      violations.push(`G13 E7 pictures repeat: ${items.join(',')}`);
    }
    if (new Set(words.map((word) => word.stem)).size !== items.length) {
      violations.push(`G13 E7 stems repeat: ${items.join(',')}`);
    }
    const conflict = ctx.index.content.pictureConflicts.find(
      ([a, b]) => items.includes(a) && items.includes(b),
    );
    if (conflict) violations.push(`G14 E7 picture conflict: ${conflict.join(',')}`);
  }
  return violations;
}

/** One program step with its state, re-derived from the progress (engine design §6.1). */
export interface StepState {
  step: StepDef;
  started: boolean;
  complete: boolean;
}

export function stepStates(index: ContentIndex, progress: ProgressMap): StepState[] {
  return index.content.steps.map((step) => {
    const letterIn = step.letter === null || progress[step.letter] !== undefined;
    const syllablesIn = step.syllables.filter((id) => progress[id] !== undefined).length;
    return {
      step,
      started: step.kind === 'vowel' ? letterIn : syllablesIn > 0,
      complete: letterIn && syllablesIn === step.syllables.length,
    };
  });
}

export function startedSteps(index: ContentIndex, progress: ProgressMap): Set<StepId> {
  return new Set(
    stepStates(index, progress)
      .filter((state) => state.started)
      .map((state) => state.step.id),
  );
}

/**
 * D5/G6 unlock rule re-checked from the attempt log, for a session about to start a NEW step:
 * every introduced letter and syllable of the current level needs >= minFirstAttempts first
 * attempts among its last `window`, >= minAccuracy of them right, and right answers on
 * >= minCorrectDays days. A continuation, the first GATE_FREE_LETTERS letters and the end of
 * the program pass.
 */
export function gateViolations(
  index: ContentIndex,
  params: EngineParams,
  progress: ProgressMap,
  history: readonly AttemptLog[],
): string[] {
  const states = stepStates(index, progress);
  const next = states.find((state) => !state.complete);
  if (!next || next.started) return [];
  const level: LevelId | undefined = states.filter((state) => state.started).at(-1)?.step.level;
  const letters = index.content.letters.filter((letter) => progress[letter.id]).length;
  if (level === undefined || letters < GATE_FREE_LETTERS) return [];
  const gateItems: ItemId[] = [
    ...index.content.letters.filter((l) => l.level === level && progress[l.id]).map((l) => l.id),
    ...index.content.syllables.filter((s) => s.level === level && progress[s.id]).map((s) => s.id),
  ];
  const violations: string[] = [];
  for (const id of gateItems) {
    const record = progress[id];
    if (record?.introducedBy === 'parent' && record.gradedCount < params.unlock.minFirstAttempts) {
      continue; // Z4: a parent-known item is exempt until it has enough answers.
    }
    const firsts = history.filter((a) => a.target === id && a.attemptNo === 1);
    const window = firsts.slice(-params.unlock.window);
    const right = window.filter((a) => a.correct && !a.hintUsed).length;
    const days = new Set(firsts.filter((a) => a.correct && !a.hintUsed).map((a) => a.date)).size;
    const accuracy = window.length === 0 ? 0 : right / window.length;
    if (
      window.length < params.unlock.minFirstAttempts ||
      accuracy < params.unlock.minAccuracy ||
      days < params.unlock.minCorrectDays
    ) {
      violations.push(
        `G6 ${next.step.id} unlocked while ${id} has ${String(right)}/${String(window.length)} right on ${String(days)} day(s)`,
      );
    }
  }
  return violations;
}

/** D5 brake, counted here: introduced letters/syllables in box 0 that were answered at least once. */
export function brakeViolations(progress: ProgressMap, params: EngineParams): string[] {
  const inBoxZero = Object.values(progress).filter(
    (record) =>
      record !== undefined &&
      params.brake.kinds.includes(record.kind) &&
      record.box === 0 &&
      record.gradedCount > 0,
  ).length;
  return inBoxZero > params.brake.maxBox0Items
    ? [`brake: new material with ${String(inBoxZero)} answered items in box 0`]
    : [];
}

export interface SessionAnswer {
  exercise: ExerciseId;
  answer: TaskAnswer;
}

/** G6 weak day (UWAGI 60% criterion): no new material after >= 5 answers with < 60% right. */
export function weakDayViolations(
  answers: readonly SessionAnswer[],
  params: EngineParams,
): string[] {
  const graded = answers.filter(
    (a) => a.answer !== 'ungraded' && a.exercise !== 'E0_FIRST_SOUND_PIC',
  );
  const right = graded.filter((a) => a.answer === 'correct').length;
  return graded.length >= params.weakDay.minAnswers &&
    right / graded.length < params.weakDay.minAccuracy
    ? [`weak day: new material after ${String(right)}/${String(graded.length)} right`]
    : [];
}

interface ItemDay {
  start: Box | null;
  graded: number;
  rose: boolean;
}

export interface LeitnerWatch {
  /** Call once per answered task with the child's answer and the events answerTask returned. */
  check(task: Task, answer: TaskAnswer, events: readonly EngineEvent[], today: LocalDate): string[];
}

/**
 * G5 from the engine's boxChanged events: only the first graded answer of the day, right and
 * scheduled, may raise the box, by exactly `leitner.up`, once a day; a drop never goes below the
 * start-of-day box minus `leitner.down`; only the task's target changes.
 */
export function createLeitnerWatch(params: EngineParams): LeitnerWatch {
  const days = new Map<string, ItemDay>();
  return {
    check(task, answer, events, today) {
      const violations: string[] = [];
      const key = `${task.target}@${today}`;
      const day = days.get(key) ?? { start: null, graded: 0, rose: false };
      for (const event of events) {
        if (event.type !== 'boxChanged') continue;
        if (event.item !== task.target) {
          violations.push(`G5 ${event.item} changed box on a task for ${task.target}`);
          continue;
        }
        const start = day.start ?? event.from;
        day.start = start;
        if (event.to > event.from) {
          if (answer !== 'correct') violations.push(`G5 ${key} rose on a "${answer}" answer`);
          if (!task.scheduled) violations.push(`G5 ${key} rose on an unscheduled task`);
          if (day.graded > 0) violations.push(`G5 ${key} rose on a later answer of the day`);
          if (day.rose) violations.push(`G5 ${key} rose twice`);
          if (event.to - event.from !== params.leitner.up) {
            violations.push(`G5 ${key} rose by ${String(event.to - event.from)}`);
          }
          day.rose = true;
        } else if (event.to < Math.max(0, start - params.leitner.down)) {
          violations.push(`G5 ${key} dropped from ${String(start)} to ${String(event.to)}`);
        }
      }
      if (task.graded) day.graded += 1;
      days.set(key, day);
      return violations;
    },
  };
}
```

- [ ] **Step 4: Run the test and the type check**

Run: `npx vitest run tests/simulation/checks.test.ts`

Expected: `Tests  19 passed (19)`.

Run: `npx tsc -b`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add tests/simulation/childModel.ts tests/simulation/checks.ts tests/simulation/checks.test.ts
git commit -m "test(simulation): add a seeded child model and engine-independent rule checks"
```

---

### Task 33: 30-day simulation and `npm run simulate`

**Files:**
- Create: `tests/simulation/simulate.ts`
- Test: `tests/simulation/simulation.test.ts`
- Modify: `package.json` (script `simulate`)

One run is one simulated child over 30 days, with one regular session a day.

Each day:
1. Load the snapshot from the in-memory repository, with the attempts of the last `session.confusionWindowDays` days.
2. Check that `sessionForToday` says `regular`.
3. Start the session and store its record and `sessionState`.
4. For every task:
   - run the display and shape checks;
   - at the first new-material task, run the weak-day, brake and gate checks;
   - let the child answer;
   - run the G5 watch on the answer's events;
   - commit the changed progress, the logged attempts and the session record.
5. At the end, store the final record and delete `sessionState`.
6. Read the day back and compare it with the engine state. Check that `sessionForToday` says `doneForToday`. Check that at most `pacing.maxNewStepsPerDay` steps started.

The test runs five rows of 100 seeded runs each:
- p = 0.85 with normal and short sessions: the UWAGI criterion (vowels, M and L by day 30) in at least 95 runs, and no violation.
- p = 0.60 with normal and short sessions: no violation. At p = 0.60 the 80% gate refuses almost every step before the 60% rule is needed, so these two rows can hardly fail on that rule: with the weak-day rule removed from the engine they report 1 and 0 violations.
- p = 0.60 with normal sessions and the gate lowered to 60% (`unlock.minAccuracy` 0.6): no violation, and at least one checkpoint refused for `weakDay`. This row is the scenario for the UWAGI 60% clause ("Przy 60%: nowy krok nie pojawia się w sesji, w której przed nim padło co najmniej 5 odpowiedzi, a poprawnych było mniej niż 60%"): with the weak-day rule removed it reports 44 violations (`weak day: new material after 2/5 right`, …), and the p = 0.85 rows report 20 and 17.

Each row prints the day-by-day table of seed 1 and a one-line summary. `README.md` (Task 35) explains the columns.

- [ ] **Step 1: Write the failing test**

Create `tests/simulation/simulation.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import type { EngineParams, SessionLength } from '../../src/engine/types';
import {
  formatDays,
  formatRow,
  meetsProgressCriterion,
  simulate,
  simulationIndex,
  type SimulationResult,
} from './simulate';

const SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

async function runRow(
  p: number,
  length: SessionLength,
  params: EngineParams = DEFAULT_ENGINE_PARAMS,
): Promise<SimulationResult[]> {
  const results: SimulationResult[] = [];
  for (const seed of SEEDS) results.push(await simulate({ p, length, seed, params }));
  return results;
}

/** Prints the row (vitest shows it with --silent=false) and returns every violation found. */
function report(title: string, results: readonly SimulationResult[]): string[] {
  const [first] = results;
  if (first) console.log(formatDays(title, first));
  console.log(formatRow(title, simulationIndex, results));
  return results.flatMap((r) => r.violations.map((v) => `seed ${String(r.seed)}, ${v}`));
}

// UWAGI "Etap 2, symulacja 30 dni". Thresholds: R3 engine design §12 (500/500 and 489/500 runs
// met the criterion in the prototype). Change them only together with docs/UWAGI decision 5.
describe('30-day simulation, real curriculum and engine, seeds 1-100', () => {
  it.each([
    { p: 0.85, length: 'normal' as const, minRuns: 95 },
    { p: 0.85, length: 'short' as const, minRuns: 95 },
  ])(
    'child right $p, $length sessions: vowels, M and L by day 30 in >= $minRuns runs; no violations',
    async ({ p, length, minRuns }) => {
      const results = await runRow(p, length);
      const violations = report(`p=${String(p)} ${length}`, results);
      expect(violations.slice(0, 10)).toEqual([]);
      const met = results.filter((r) => meetsProgressCriterion(simulationIndex, r)).length;
      expect(met).toBeGreaterThanOrEqual(minRuns);
    },
    120_000,
  );

  it.each([
    { p: 0.6, length: 'normal' as const },
    { p: 0.6, length: 'short' as const },
  ])(
    'child right $p, $length sessions: no new material after a weak start; no violations',
    async ({ p, length }) => {
      const results = await runRow(p, length);
      const violations = report(`p=${String(p)} ${length}`, results);
      expect(violations.slice(0, 10)).toEqual([]);
    },
    120_000,
  );

  // At p = 0.6 the 80% gate refuses before the 60% rule is needed. With the gate at 60% the
  // weak-day rule is what stops new material; without it this row reports violations.
  it('child right 0.6, normal sessions, gate at 60%: the weak-day rule refuses; no violations', async () => {
    const params: EngineParams = {
      ...DEFAULT_ENGINE_PARAMS,
      unlock: { ...DEFAULT_ENGINE_PARAMS.unlock, minAccuracy: 0.6 },
    };
    const results = await runRow(0.6, 'normal', params);
    const violations = report('p=0.6 normal, gate 60%', results);
    expect(violations.slice(0, 10)).toEqual([]);
    const weakDays = results.flatMap((r) => r.days).filter((d) => d.decision === 'weakDay');
    expect(weakDays.length).toBeGreaterThan(0);
  }, 120_000);
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run tests/simulation/simulation.test.ts`

Expected: FAIL with:
- `Error: Cannot find module './simulate' imported from …/tests/simulation/simulation.test.ts`
- `Tests  no tests`

- [ ] **Step 3: Write the simulation and the script**

Create `tests/simulation/simulate.ts`:

```ts
/**
 * The 30-day simulation (UWAGI "Etap 2, symulacja 30 dni"): the real curriculum and engine, a
 * seeded child, one regular session a day, every answer stored through the in-memory repository
 * and read back the next day. Deterministic: same options, same result.
 */
import { curriculum } from '../../src/content/curriculum';
import { indexContent } from '../../src/content/index';
import { addDays } from '../../src/engine/dates';
import { DEFAULT_ENGINE_PARAMS } from '../../src/engine/params';
import { createRng } from '../../src/engine/rng';
import {
  answerTask,
  nextTask,
  sessionForToday,
  sessionRecordOf,
  startSession,
} from '../../src/engine/session';
import type {
  AttemptLog,
  ContentIndex,
  EngineContext,
  EngineParams,
  ItemId,
  LocalDate,
  ProgressMap,
  SessionLength,
  SessionRecord,
  StepId,
  Task,
} from '../../src/engine/types';
import { createMemoryRepository } from '../../src/storage/memoryRepository';
import { progressMapOf } from '../../src/storage/types';
import { answerAsChild } from './childModel';
import {
  brakeViolations,
  createLeitnerWatch,
  displayViolations,
  gateViolations,
  startedSteps,
  taskShapeViolations,
  weakDayViolations,
  type SessionAnswer,
} from './checks';

export const SIMULATION_START: LocalDate = '2027-01-04';
export const SIMULATION_DAYS = 30;
/** Active time per task: 20 tasks take 500 s, so the time limit (G25) never ends a session. */
export const TASK_MS = 25_000;
const DAY_MS = 86_400_000;
const START_MS = Date.parse(`${SIMULATION_START}T09:00:00Z`);
/** More tasks than any session can have: reaching it means nextTask never ended the session. */
const MAX_TASKS = 100;

export const simulationIndex: ContentIndex = indexContent(curriculum);

export interface SimulationOptions {
  /** Probability that an attempt is right. */
  p: number;
  length: SessionLength;
  seed: number;
  days?: number;
  params?: EngineParams;
}

export interface DayReport {
  day: number;
  date: LocalDate;
  tasks: number;
  graded: number;
  correct: number;
  /** Steps started today (at most one: UWAGI). */
  stepsStarted: StepId[];
  continuedStep: StepId | null;
  introduced: readonly ItemId[];
  /** Checkpoint outcome: newStep, continueStep or the refusal (gate, brake, weakDay…). */
  decision: string;
}

export interface SimulationResult {
  seed: number;
  days: DayReport[];
  /** Day on which each step started. */
  stepDays: ReadonlyMap<StepId, number>;
  violations: string[];
}

function decisionOf(record: SessionRecord): string {
  const decision = record.checkpoint?.decision;
  if (!decision) return 'no checkpoint';
  return decision.kind === 'none' ? decision.reason : decision.kind;
}

/** Same records in both maps (the app keeps only what the repository stored). */
function sameProgress(stored: ProgressMap, engine: ProgressMap): boolean {
  const ids = new Set([...Object.keys(stored), ...Object.keys(engine)]);
  for (const id of ids) {
    const key = id as ItemId;
    if (JSON.stringify(stored[key]) !== JSON.stringify(engine[key])) return false;
  }
  return true;
}

export async function simulate(options: SimulationOptions): Promise<SimulationResult> {
  const params = options.params ?? DEFAULT_ENGINE_PARAMS;
  const index = simulationIndex;
  const ctx: EngineContext = { index, params, audio: { has: () => true, isRecorded: () => true } };
  const repository = createMemoryRepository();
  const child = createRng(options.seed * 7919 + 13);
  const leitner = createLeitnerWatch(params);
  const history: AttemptLog[] = [];
  const days: DayReport[] = [];
  const stepDays = new Map<StepId, number>();
  const violations: string[] = [];

  for (let day = 1; day <= (options.days ?? SIMULATION_DAYS); day++) {
    const today = addDays(SIMULATION_START, day - 1);
    const dayStart = START_MS + (day - 1) * DAY_MS;
    const report = (found: readonly string[]) => {
      for (const violation of found) violations.push(`day ${String(day)}: ${violation}`);
    };
    const snapshot = await repository.loadSnapshot(
      addDays(today, -params.session.confusionWindowDays),
    );
    const kind = sessionForToday(today, snapshot.sessions, snapshot.settings);
    if (kind !== 'regular') report([`sessionForToday gave ${kind}, expected regular`]);
    const sessionId = `${today}#1`;
    let state = startSession(ctx, {
      id: sessionId,
      kind: 'regular',
      today,
      now: dayStart,
      seed: options.seed * 1000 + day,
      length: options.length,
      progress: progressMapOf(snapshot.progress),
      attempts: snapshot.attempts,
      sessions: snapshot.sessions,
    });
    const before = startedSteps(index, state.progress);
    await repository.commit({ session: sessionRecordOf(state, null), sessionState: state });

    const planned: Task[] = [];
    const answers: SessionAnswer[] = [];
    let newMaterialChecked = false;
    for (;;) {
      if (planned.length === MAX_TASKS) {
        report([`session did not end after ${String(MAX_TASKS)} tasks`]);
        break;
      }
      const next = nextTask(ctx, state, { activeMs: planned.length * TASK_MS });
      state = next.state;
      if (next.kind === 'end') break;
      const task = next.task;
      report(displayViolations(task, index, state.progress));
      report(
        taskShapeViolations(task, {
          index,
          params,
          today,
          progress: state.progress,
          previous: planned,
        }),
      );
      if (task.source === 'new' && !newMaterialChecked) {
        newMaterialChecked = true;
        report(weakDayViolations(answers, params));
        report(brakeViolations(state.progress, params));
        report(gateViolations(index, params, state.progress, history));
      }
      planned.push(task);

      const at = dayStart + task.index * TASK_MS;
      const { answer, attempts } = answerAsChild(task, options.p, child, {
        index,
        sessionId,
        date: today,
        at,
      });
      const result = answerTask(ctx, state, { taskId: task.id, answer, attempts, at });
      report(leitner.check(task, answer, result.events, today));
      state = result.state;
      history.push(...result.logged);
      answers.push({ exercise: task.exercise, answer });
      // What the app stores after every answer. The app also stores `sessionState: state` here
      // (resume, R3); the simulation stores it only at the start and clears it at the end:
      // copying it after every answer made the four rows take 186 s instead of 44 s.
      await repository.commit({
        progress: result.changed,
        attempts: result.logged,
        session: sessionRecordOf(state, null),
      });
    }

    const record = sessionRecordOf(state, dayStart + planned.length * TASK_MS);
    await repository.commit({ session: record, sessionState: null });
    const stored = await repository.loadSnapshot(today);
    if (!sameProgress(progressMapOf(stored.progress), state.progress)) {
      report(['stored progress differs from the engine state (a change missing from "changed")']);
    }
    if (sessionForToday(today, stored.sessions, stored.settings) !== 'doneForToday') {
      report(['a finished session does not close the day']);
    }
    const started = [...startedSteps(index, state.progress)].filter((id) => !before.has(id));
    if (started.length > params.pacing.maxNewStepsPerDay) {
      report([`${String(started.length)} steps started: ${started.join(', ')}`]);
    }
    for (const id of started) stepDays.set(id, day);
    days.push({
      day,
      date: today,
      tasks: record.tasks,
      graded: record.graded,
      correct: record.correct,
      stepsStarted: started,
      continuedStep: record.continuedStep,
      introduced: record.introduced,
      decision: decisionOf(record),
    });
  }
  return { seed: options.seed, days, stepDays, violations };
}

/** UWAGI at 85%: at least the vowels and M and L introduced (their steps started) by day 30. */
export function meetsProgressCriterion(index: ContentIndex, result: SimulationResult): boolean {
  return index.content.steps
    .filter((s) => s.kind === 'vowel' || s.letter === 'letter:m' || s.letter === 'letter:l')
    .every((step) => result.stepDays.has(step.id));
}

const percent = (correct: number, graded: number): string =>
  graded === 0 ? '-' : `${String(Math.round((100 * correct) / graded))}%`;

/** The per-day summary printed by the simulation test (columns: README, "Symulacja 30 dni"). */
export function formatDays(title: string, result: SimulationResult): string {
  const step = 13; // 'step:closed-1'
  const header = [
    'day',
    'date'.padEnd(10),
    'tasks',
    'right/graded',
    'accuracy',
    'step started'.padEnd(step),
    'continued'.padEnd(step),
    'checkpoint'.padEnd(step),
    'introduced',
  ].join('  ');
  const lines = result.days.map((d) =>
    [
      String(d.day).padStart(3),
      d.date.padEnd(10),
      String(d.tasks).padStart(5),
      `${String(d.correct)}/${String(d.graded)}`.padStart(12),
      percent(d.correct, d.graded).padStart(8),
      (d.stepsStarted.join(',') || '-').padEnd(step),
      (d.continuedStep ?? '-').padEnd(step),
      d.decision.padEnd(step),
      d.introduced.join(' ') || '-',
    ].join('  '),
  );
  return [`${title} (seed ${String(result.seed)})`, header, ...lines].join('\n');
}

function median(values: readonly number[]): number | undefined {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** One line per row of the test: how many runs met the criterion, when L started, violations. */
export function formatRow(
  title: string,
  index: ContentIndex,
  results: readonly SimulationResult[],
): string {
  const met = results.filter((r) => meetsProgressCriterion(index, r)).length;
  const lStep = index.content.steps.find((s) => s.letter === 'letter:l')?.id;
  const lDays = results.flatMap((r) => {
    const day = lStep === undefined ? undefined : r.stepDays.get(lStep);
    return day === undefined ? [] : [day];
  });
  const violations = results.reduce((n, r) => n + r.violations.length, 0);
  return (
    `${title}: vowels+M+L started in ${String(met)}/${String(results.length)} runs; ` +
    `L started in ${String(lDays.length)} runs, median day ${String(median(lDays) ?? '-')}; ` +
    `steps started by day 30: median ${String(median(results.map((r) => r.stepDays.size)) ?? '-')}; ` +
    `violations: ${String(violations)}`
  );
}
```

In `package.json` (`scripts`), replace:

```json
    "test:e2e": "playwright test",
```

with:

```json
    "test:e2e": "playwright test",
    "simulate": "vitest run tests/simulation/simulation.test.ts --silent=false",
```

- [ ] **Step 4: Run the simulation**

Run: `npm run simulate`

Expected:
- `Tests  5 passed (5)`.
- Five tables and five summary lines. The runs are seeded, so the summary lines are exactly these (the replay of this plan printed them with this engine and curriculum):

```
p=0.85 normal: vowels+M+L started in 100/100 runs; L started in 100 runs, median day 15; steps started by day 30: median 11; violations: 0
p=0.85 short: vowels+M+L started in 97/100 runs; L started in 97 runs, median day 21; steps started by day 30: median 9; violations: 0
p=0.6 normal: vowels+M+L started in 0/100 runs; L started in 0 runs, median day -; steps started by day 30: median 4; violations: 0
p=0.6 short: vowels+M+L started in 0/100 runs; L started in 0 runs, median day -; steps started by day 30: median 4; violations: 0
p=0.6 normal, gate 60%: vowels+M+L started in 14/100 runs; L started in 14 runs, median day 24; steps started by day 30: median 7; violations: 0
```

The first table (seed 1, p = 0.85, normal) begins like this:

```
p=0.85 normal (seed 1)
day  date        tasks  right/graded  accuracy  step started   continued      checkpoint     introduced
  1  2027-01-04      3           0/0         -  step:a         -              newStep        letter:a phon:k phon:l
  2  2027-01-05      6           1/3       33%  step:u         -              newStep        letter:u
  3  2027-01-06     13         10/10      100%  step:i         -              newStep        letter:i phon:m phon:s
```

If a row fails, the assertion lists the first violations as `seed N, day D: <message>`, for example `seed 2, day 20: weak day: new material after 2/5 right`. To investigate:
1. Call `simulate({ p, length, seed })` for that seed in a scratch test file, print `formatDays`, and delete the file afterwards.
2. A violation is an engine bug. Fix it in Part B's code, not in the checks.
3. Change a check only when it misreads R3 or the owner defaults, and list that change as a deviation in your report.
4. A criterion failure (fewer than 95 runs) is a tuning question for UWAGI decision 5. Report the five summary lines and wait for the owner's decision. Do not lower `minRuns` or change `DEFAULT_ENGINE_PARAMS` on your own.

- [ ] **Step 5: Type check and lint**

Run: `npx tsc -b && npx eslint tests/simulation`

Expected: no output, exit code 0.

- [ ] **Step 6: Commit**

```bash
git add tests/simulation/simulate.ts tests/simulation/simulation.test.ts package.json
git commit -m "test(simulation): add the 30-day simulation and npm run simulate"
```

---

### Task 34: Property-based test for 13.4 on random progress states

**Files:**
- Test: `tests/simulation/decodable.property.test.ts`

fast-check builds a progress state the app can reach, from a few shrinkable numbers:
- a prefix of the program's steps, plus part of the next step (letter first);
- letters the parent marked as known (`applyKnownLetters`);
- a share of the reading words whose letters are known;
- E0 phonemes;
- random boxes, due dates and recent answers (`newProgress` plus random fields);
- an attempt log with confusions.

The test then plays one whole session, regular or extra, short or normal, with a seeded child. Every task must pass `displayViolations`: no shown string with an unknown grapheme (G1 split, G2 soft-I rules, G3). Personal words come in Etap 3. The second test checks that the generator reaches the end of the program, words and parent-known letters.

Part B already implements this behaviour, so the test passes when written. Step 3 proves that it can fail.

- [ ] **Step 1: Write the test**

Create `tests/simulation/decodable.property.test.ts`:

```ts
// @vitest-environment node
// SPEC 13.4: no string shown to the child (word, syllable tile, distractor, personal word) contains
// a grapheme the child has not been introduced to. Property-based, on random progress states,
// with the grapheme split and the soft-I rules (G1, G2). Personal words come in Etap 3.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { curriculum } from '../../src/content/curriculum';
import { indexContent, itemKindOf } from '../../src/content/index';
import { addDays, daysBetween } from '../../src/engine/dates';
import { applyKnownLetters, newProgress } from '../../src/engine/leitner';
import { DEFAULT_ENGINE_PARAMS as params } from '../../src/engine/params';
import { createRng } from '../../src/engine/rng';
import { answerTask, nextTask, startSession } from '../../src/engine/session';
import type {
  AttemptLog,
  Box,
  EngineContext,
  FirstAttempt,
  ItemId,
  ItemProgress,
  LetterId,
  LocalDate,
  ProgressMap,
  Rng,
  SessionKind,
  SessionLength,
} from '../../src/engine/types';
import { answerAsChild } from './childModel';
import { displayViolations } from './checks';

const index = indexContent(curriculum);
const ctx: EngineContext = { index, params, audio: { has: () => true, isRecorded: () => true } };
const TODAY: LocalDate = '2027-03-01';
const NOW = Date.parse(`${TODAY}T09:00:00Z`);
const BOXES: readonly Box[] = [0, 1, 2, 3, 4, 5];

/** A progress state the app can reach, described by a few numbers fast-check can shrink. */
interface StateShape {
  /** Program steps fully introduced, in order. */
  stepsDone: number;
  /** Items of the next step introduced (its letter first, then its syllables in order). */
  partial: number;
  /** Letters the parent marked as known (Z4), possibly far ahead of the program. */
  known: LetterId[];
  /** Percent of the available reading words already introduced. */
  wordPercent: number;
  /** E0 phonemes already introduced. */
  phonemes: number;
  /** Boxes, due dates, recent answers and the confusion log come from this seed. */
  seed: number;
  /** The child's accuracy in the session played on this state, in percent. */
  accuracy: number;
  length: SessionLength;
  kind: SessionKind;
}

const shapes: fc.Arbitrary<StateShape> = fc.record({
  stepsDone: fc.integer({ min: 0, max: index.content.steps.length }),
  partial: fc.nat({ max: 12 }),
  known: fc.subarray(index.content.letters.map((letter) => letter.id)),
  // Integers, not fc.double: fast-check biases doubles towards extreme values such as 1e-300.
  wordPercent: fc.integer({ min: 0, max: 100 }),
  phonemes: fc.nat({ max: index.content.phonemes.length }),
  seed: fc.nat(),
  accuracy: fc.integer({ min: 20, max: 100 }),
  length: fc.constantFrom<SessionLength>('short', 'normal'),
  kind: fc.constantFrom<SessionKind>('regular', 'extra'),
});

/** Introduced items in the order the program introduces them. */
function introducedIds(shape: StateShape): ItemId[] {
  const ids: ItemId[] = [];
  const steps = index.content.steps;
  for (const step of steps.slice(0, shape.stepsDone)) {
    if (step.letter) ids.push(step.letter);
    ids.push(...step.syllables);
  }
  const next = steps[shape.stepsDone];
  if (next) {
    const items: ItemId[] = [...(next.letter ? [next.letter] : []), ...next.syllables];
    ids.push(...items.slice(0, shape.partial % (items.length + 1)));
  }
  return ids;
}

/** A record with random but consistent Leitner data (dates between introduction and today). */
function randomRecord(id: ItemId, rng: Rng): ItemProgress {
  const introducedAt = addDays(TODAY, -(1 + rng.int(30)));
  const someDayBefore = () => addDays(introducedAt, rng.int(daysBetween(introducedAt, TODAY)));
  const recent: FirstAttempt[] = Array.from({ length: rng.int(params.unlock.window + 1) }, () => ({
    date: someDayBefore(),
    correct: rng.next() < 0.75,
  })).sort((a, b) => daysBetween(b.date, a.date));
  const correctDays = [...new Set(recent.filter((a) => a.correct).map((a) => a.date))];
  const box = BOXES[rng.int(BOXES.length)] ?? 0;
  return {
    ...newProgress(id, itemKindOf(id), introducedAt, 'engine', params),
    box,
    dueDate: addDays(TODAY, rng.int(10) - 3),
    correctDays,
    recent,
    gradedCount: recent.length + rng.int(5),
    masteredAt: box >= 3 && correctDays.length >= 2 ? (correctDays.at(-1) ?? null) : null,
  };
}

function buildState(shape: StateShape): { progress: ProgressMap; attempts: AttemptLog[] } {
  const rng = createRng(shape.seed);
  const ids = introducedIds(shape);
  const parts = new Set<ItemId>(ids);
  const words = index.content.words
    .filter((word) => word.role === 'reading' && word.parts.every((part) => parts.has(part)))
    .filter(() => rng.int(100) < shape.wordPercent)
    .map((word) => word.id);
  const phonemes = index.content.phonemes.slice(0, shape.phonemes).map((phoneme) => phoneme.id);
  const progress: Partial<Record<ItemId, ItemProgress>> = {};
  for (const id of [...ids, ...words, ...phonemes]) progress[id] = randomRecord(id, rng);

  // A few wrong answers between introduced letters: they make the engine prefer confused pairs.
  const letters = ids.filter((id) => itemKindOf(id) === 'letter');
  const attempts: AttemptLog[] = [];
  for (let n = rng.int(6); letters.length >= 2 && n > 0; n--) {
    const target = letters[rng.int(letters.length)] ?? 'letter:a';
    const chosen = letters.find((id) => id !== target) ?? target;
    const date = addDays(TODAY, -(1 + rng.int(13)));
    attempts.push({
      at: Date.parse(`${date}T09:00:00Z`) + n,
      date,
      sessionId: `${date}#1`,
      taskIndex: n,
      exercise: 'E2_FIND_LETTER',
      target,
      expected: null,
      chosen,
      options: [target, chosen],
      correct: false,
      attemptNo: 1,
      hintUsed: false,
      responseMs: 3000,
      scheduled: true,
    });
  }
  attempts.sort((a, b) => a.at - b.at);
  return { progress: applyKnownLetters(progress, shape.known, TODAY, params), attempts };
}

/** Plays one whole session on the state and returns every 13.4 violation of its tasks. */
function violationsOf(shape: StateShape): string[] {
  const { progress, attempts } = buildState(shape);
  const sessionId = `${TODAY}#1`;
  let state = startSession(ctx, {
    id: sessionId,
    kind: shape.kind,
    today: TODAY,
    now: NOW,
    seed: shape.seed,
    length: shape.length,
    progress,
    attempts,
    sessions: [],
  });
  const child = createRng(shape.seed + 1);
  const violations: string[] = [];
  for (let n = 0; n < 100; n++) {
    const next = nextTask(ctx, state, { activeMs: n * 25_000 });
    state = next.state;
    if (next.kind === 'end') return violations;
    const task = next.task;
    violations.push(...displayViolations(task, index, state.progress));
    const at = NOW + n * 25_000;
    const { answer, attempts: logged } = answerAsChild(task, shape.accuracy / 100, child, {
      index,
      sessionId,
      date: TODAY,
      at,
    });
    state = answerTask(ctx, state, { taskId: task.id, answer, attempts: logged, at }).state;
  }
  return [...violations, 'the session did not end after 100 tasks'];
}

describe('13.4: only introduced graphemes on screen (property-based)', () => {
  it('holds for every task of a session played on a random progress state', () => {
    fc.assert(
      fc.property(shapes, (shape) => {
        expect(violationsOf(shape)).toEqual([]);
      }),
      { seed: 20261210, numRuns: 200 },
    );
  }, 120_000);

  it('the generator reaches the whole program, parent-known letters and words', () => {
    const samples = fc.sample(shapes, { seed: 20261210, numRuns: 200 });
    const states = samples.map((shape) => buildState(shape).progress);
    const count = (test: (progress: ProgressMap) => boolean) => states.filter(test).length;
    expect(count((progress) => progress['letter:f'] !== undefined)).toBeGreaterThan(20);
    expect(
      count((progress) => Object.keys(progress).some((id) => id.startsWith('word:'))),
    ).toBeGreaterThan(50);
    expect(
      count((progress) => Object.values(progress).some((r) => r?.introducedBy === 'parent')),
    ).toBeGreaterThan(50);
  });
});
```

- [ ] **Step 2: Run the test**

Run: `npx vitest run tests/simulation/decodable.property.test.ts`

Expected: `Tests  2 passed (2)`. The replay of this plan took 2–3 s for the 200 states.

If it fails, fast-check prints the shrunk `Counterexample: [{"stepsDone":…}]` and the violations, such as `13.4 E5_FIND_SYLLABLE: "RA": grapheme R is not known yet`. That is an engine bug (Part B: candidates and distractors must come from introduced items only). Fix the engine, not the test.

- [ ] **Step 3: Prove that the test can fail, then undo**

In `violationsOf`, temporarily change

```ts
    violations.push(...displayViolations(task, index, state.progress));
```

to

```ts
    violations.push(...displayViolations(task, index, {}));
```

Run: `npx vitest run tests/simulation/decodable.property.test.ts`

Expected: FAIL with:
- `Tests  1 failed | 1 passed (2)`
- `Counterexample: [{"stepsDone":0,"partial":0,"known":["letter:g"],…}]` (the fast-check seed is fixed; the replay of this plan printed this state)
- a message like `"13.4 E2_FIND_LETTER: \"G\": grapheme G is not known yet"`

Change the line back to `state.progress`, then run:

`grep -c "displayViolations(task, index, state.progress)" tests/simulation/decodable.property.test.ts`

Expected: `1`.

- [ ] **Step 4: Run the test, the type check and the linter**

Run: `npx vitest run tests/simulation/decodable.property.test.ts`

Expected: `Tests  2 passed (2)`.

Run: `npx tsc -b && npx eslint tests/simulation`

Expected: no output, exit code 0.

- [ ] **Step 5: Commit**

```bash
git add tests/simulation/decodable.property.test.ts
git commit -m "test(simulation): property-test SPEC 13.4 on random progress states"
```

---

### Task 35: Rules in `CLAUDE.md`, the simulation in `README.md`

**Files:**
- Modify: `CLAUDE.md`, `README.md`

`CLAUDE.md` stays in Polish and terse. It gets rules for:
- graphemes;
- cue words versus reading words;
- Leitner once a day;
- prompts as audio keys, with the phrase texts in `src/content/phrases.ts` (G19);
- engine purity, and the simulation after a change of the numbers or the curriculum;
- storage: `ArrayBuffer`, not `Blob`; no `await` of non-IndexedDB work inside a transaction; reopen and retry.

`README.md` says how to run the simulation and how to read its output. Prettier ignores `*.md` (`.prettierignore`), so no formatter step is needed.

- [ ] **Step 1: Edit `CLAUDE.md`**

(a) In "Zasady", replace the line

```markdown
- Słowa w ćwiczeniach tylko z liter już poznanych (test walidacji curriculum musi przechodzić).
```

with:

```markdown
- Napis dla dziecka (słowo, kafelek, dystraktor) tylko z grafemów, które już poznało (13.4). Grafem to litera albo dwuznak (SZ, CZ, RZ, CH, DZ…; G1): dziel tekst `toGraphemes()`, sprawdzaj `decodingViolations()` (src/content/graphemes.ts), które odrzuca też miękkie „i” (S, Z, C, N, DZ przed I; spółgłoska + I + samogłoska; G2). Pilnują tego testy curriculum i test właściwości w tests/simulation/.
- Słowa `cue` (E0, E1, E3) są tylko słyszane i na obrazku – nigdy nie wyświetlaj ich tekstu. Wyświetlane są tylko litery, sylaby i słowa `reading` (G3).
- Leitner (G5): o zmianie pudełka decyduje pierwsza oceniona odpowiedź dnia. Pudełko rośnie najwyżej raz dziennie, o 1, tylko za poprawną odpowiedź w zadaniu zaplanowanym; późniejsze odpowiedzi i wypełniacze mogą je tylko obniżyć. Stanu (`new`/`learning`/`mastered`) nie zapisuj – wyliczaj go.
- Polecenie dla dziecka to sekwencja kluczy audio (G19), np. [`phr:gdzie_jest`, `ph:m`]: głoska zawsze z nagrania rodzica, fraza z pliku. Teksty fraz są w src/content/phrases.ts, nie w strings.pl.ts: dziecko ich nie widzi, a skrypt Node z Etapu 3 czyta je bez importów aplikacji. Każdy tekst przechodzi `phraseTextViolations()`.
```

(b) Replace the line

```markdown
- Logika w src/engine to czyste funkcje z testami; RNG i data wstrzykiwane.
```

with:

```markdown
- src/engine to czyste funkcje z testami: bez `Date.now()`, `Math.random()`, IndexedDB i audio, bez zmieniania argumentów; dzień (`YYYY-MM-DD`), czas i ziarno RNG są wstrzykiwane. Wszystkie liczby programu w jednym obiekcie `DEFAULT_ENGINE_PARAMS` (src/engine/params.ts); po zmianie liczb albo programu (src/content/curriculum.ts) uruchom symulację 30 dni (`npm run simulate`).
```

(c) In "Technicznie", insert these lines directly before the line that starts with `- TypeScript zostaje na 6.0.x`:

```markdown
- Dane tylko przez repozytorium z src/storage (idb + IndexedDB); silnik dostaje migawkę i zwraca zmiany, a `commit()` zapisuje je w jednej transakcji.
- Nagrania jako `ArrayBuffer` + `mimeType`, nigdy `Blob` (WebKit gubi Bloby w IndexedDB, WebKit 235687). `Blob` zamieniaj (`await blob.arrayBuffer()`) przed otwarciem transakcji.
- W transakcji i w kroku migracji czekaj (`await`) tylko na żądania IndexedDB tej transakcji – nigdy na timer, `fetch` ani `blob.arrayBuffer()`, bo transakcja zatwierdzi się w połowie. Wszystkie zapisy wydaj przed pierwszym `await`; gdy `put()` rzuci synchronicznie, wywołaj `tx.abort()`.
- Utracone połączenie (`InvalidStateError`, `UnknownError` – iPadOS po powrocie z tła): zamknij, otwórz ponownie raz i powtórz operację raz; `QuotaExceededError` nigdy nie powtarzaj. Klucze deterministyczne i `put` (nie `add`), więc powtórka jest idempotentna. Błędy rozpoznawaj po `error.name`, nie przez `instanceof`.
- Schemat bazy: kroki w src/storage/migrations.ts tylko dopisuj (wydanego kroku nie zmieniaj); nowa wersja = nowy krok + pełny, zamrożony typ `AppDbV<N>` w src/storage/schema.ts + test z poprzedniej wersji. Nazwy bazy (`czytam-z-sowka`) nie zmieniaj. Po `versionchange` (nowsza wersja w innym oknie) połączenie się zamyka, a stan to `outdated`.
- Testy bazy: `// @vitest-environment node`, `import 'fake-indexeddb/auto'` i nowy `IDBFactory` przed każdym testem (w jsdom `ArrayBuffer`, `Blob` i `DOMException` pochodzą z innego realm).
```

(d) Replace the line

```markdown
- Komendy: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run check` (lint + typy + testy + build + budżet rozmiaru).
```

with:

```markdown
- Komendy: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run simulate` (symulacja 30 dni z tabelami), `npm run check` (lint + typy + testy + build + budżet rozmiaru).
```

- [ ] **Step 2: Edit `README.md`**

(a) Replace the "Stan" paragraph

```markdown
Stan: **Etap 1 – szkielet** (ekran startowy z odblokowaniem dźwięku, blokada gestów, układ
poziomy, instalacja jako PWA, działanie offline, wdrożenie na GitHub Pages).
```

with:

```markdown
Stan: **Etap 2 – treści i silnik** (program nauki sprawdzony testami, silnik sesji z powtórkami
Leitnera, zapis postępu w bazie na tablecie, symulacja 30 dni). Na Etapie 1 powstał szkielet:
ekran startowy z odblokowaniem dźwięku, blokada gestów, układ poziomy, instalacja jako PWA,
działanie offline i wdrożenie na GitHub Pages. Ćwiczeń dziecko jeszcze nie widzi.
```

(b) Insert this section directly before the line `## Pełne sprawdzenie`:

````markdown
## Symulacja 30 dni

Symulacja sprawdza tempo programu (decyzja 5 i G6 w
[docs/UWAGI-DO-SPECYFIKACJI.md](docs/UWAGI-DO-SPECYFIKACJI.md)) na prawdziwym programie nauki
i silniku: symulowane dziecko przez 30 dni robi jedną sesję dziennie i odpowiada poprawnie
z prawdopodobieństwem 85% albo 60%, w sesjach normalnych i krótkich, po 100 przebiegów (ziarna
1–100, więc wynik jest zawsze ten sam). Piąty wiersz to 60% w sesjach normalnych z progiem
odblokowania obniżonym do 60%: w nim nowy materiał zatrzymuje dopiero reguła słabego dnia.
Działa w ramach `npm test`; tabele pokazuje:

```bash
npm run simulate
```

Dla każdego wiersza (np. `p=0.85 normal`) test wypisuje przebieg z ziarnem 1, dzień po dniu:

| Kolumna | Znaczenie |
|---|---|
| `tasks` | zadania w sesji |
| `right/graded`, `accuracy` | odpowiedzi poprawne za pierwszym razem i bez podpowiedzi / wszystkie ocenione (bez E0) |
| `step started` | krok programu rozpoczęty tego dnia (najwyżej jeden) |
| `continued` | krok, którego rodzina sylab była kontynuowana |
| `checkpoint` | decyzja o nowym materiale: `newStep`, `continueStep` albo powód odmowy – `gate` (warunek odblokowania), `brake` (więcej niż 2 elementy w pudełku 0), `weakDay` (co najmniej 5 odpowiedzi i mniej niż 60% poprawnych), `alreadyToday`, `noRoom`, `missingAudio`, `adventureComplete`; `no checkpoint` – sesja skończyła się wcześniej |
| `introduced` | elementy wprowadzone w sesji (litery, sylaby, słowa, głoski E0); po odmowie `weakDay` albo `brake` także żadne nowe słowo |

Pod tabelą jest podsumowanie wszystkich 100 przebiegów: w ilu dziecko poznało samogłoski oraz M i L
(ich kroki się zaczęły), mediana dnia startu L, mediana liczby rozpoczętych kroków i liczba naruszeń.

Test nie przechodzi, gdy przy 85% poprawnych odpowiedzi samogłoski oraz M i L poznało mniej niż 95
ze 100 symulowanych dzieci, gdy w piątym wierszu reguła słabego dnia ani razu nie odmówiła albo gdy
którykolwiek przebieg narusza regułę: napis z niepoznanym grafemem (13.4), więcej niż jeden nowy
krok dziennie, nowy materiał przed spełnieniem warunku odblokowania, mimo hamulca albo po słabym
początku sesji (G6), pudełko Leitnera rosnące więcej niż raz dziennie (G5), za dużo lub za gęsto
powtórzeń jednego elementu w sesji (G15), poprawna odpowiedź w tym samym miejscu więcej niż 2 razy
z rzędu (G13), dwa obrazki pasujące do jednego słowa w E7 (G14). Komunikat błędu
podaje pierwsze naruszenia z numerem ziarna i dnia. Liczby programu (próg 80%, okno 5 prób,
hamulec…) są w `DEFAULT_ENGINE_PARAMS` (`src/engine/params.ts`).

````

(c) Insert this section directly before the line `## Test na prawdziwym tablecie przed wdrożeniem`:

```markdown
## Jak sprawdzić Etap 2 na tablecie

- [ ] W zainstalowanej aplikacji panel rodzica pokazuje „Baza danych: działa (wersja 1)” (na iPadzie
      sprawdź też po ponownym uruchomieniu z ikony).

```

- [ ] **Step 3: Check the edits**

Run: `git diff --stat CLAUDE.md README.md`

Expected:

```
 CLAUDE.md | 15 ++++++++++++---
 README.md | 49 +++++++++++++++++++++++++++++++++++++++++++++++--
 2 files changed, 59 insertions(+), 5 deletions(-)
```

Run: `grep -c "npm run simulate" CLAUDE.md README.md`

Expected: `CLAUDE.md:2` and `README.md:1`.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md README.md
git commit -m "docs: add storage, engine and simulation rules; explain the 30-day simulation"
```

---

### Task 36: Final verification

**Files:** none (verification only).

- [ ] **Step 1: Full check (lint, types, tests, build, size budget)**

Run: `npm run check`

Expected: exit code 0, with these lines among the output:

```
> eslint . && prettier --check .
All matched files use Prettier code style!
> tsc -b
 Test Files  51 passed (51)
      Tests  598 passed (598)
> tsc -b && vite build
298.3 KB  total gzip, whole package without audio (limit 500 KB)
```

- ESLint prints no problem and `tsc -b` prints nothing.
- The suite took 67 s in the last replay of this plan (72–108 s in the earlier ones), most of it in `tests/simulation/simulation.test.ts` (each of its five rows has a 120 s timeout); durations vary with the machine.
- The budget line must stay under 500 KB (Etap 1 baseline: `295.4 KB`).

- [ ] **Step 2: e2e in both projects**

If something already listens on port 4373, stop it first: Playwright reuses a running server (`reuseExistingServer`).

Run: `npm run test:e2e`

Expected: `24 passed` and `2 skipped` (26 tests).
- In the replays, the first `[android-tablet]` test of each of the 6 workers took 17–22 s of its 30 s timeout. If such a test fails with `Test timeout of 30000ms exceeded` while the machine is busy, run `npm run test:e2e` again with nothing else running (the replay needed a second run), or run `npx playwright test --workers=2` (on a busy machine the replay passed that way). A failure that repeats, or any other failure, is a real one.
- The two skipped tests are the existing `[ipad]` skips: `the app opens offline after the first visit` and `lifting the finger after the 3 s hold keeps the parent screen open`.
- `parent screen needs a 3 s hold, and "Wróć" returns to Start` passes in `[android-tablet]` and `[ipad]`, including the new `db-status` assertion (`działa (wersja 1)`).

- [ ] **Step 3: The simulation report**

Run: `npm run simulate`

Expected: `Tests  5 passed (5)` and these five summary lines (the runs are seeded, so they are exactly the lines of Task 33):

```
p=0.85 normal: vowels+M+L started in 100/100 runs; L started in 100 runs, median day 15; steps started by day 30: median 11; violations: 0
p=0.85 short: vowels+M+L started in 97/100 runs; L started in 97 runs, median day 21; steps started by day 30: median 9; violations: 0
p=0.6 normal: vowels+M+L started in 0/100 runs; L started in 0 runs, median day -; steps started by day 30: median 4; violations: 0
p=0.6 short: vowels+M+L started in 0/100 runs; L started in 0 runs, median day -; steps started by day 30: median 4; violations: 0
p=0.6 normal, gate 60%: vowels+M+L started in 14/100 runs; L started in 14 runs, median day 24; steps started by day 30: median 7; violations: 0
```

- [ ] **Step 4: Scope and privacy checks**

```bash
git diff --stat bf4231d -- ANALIZA.md SPEC.md
git log --format='%h %s' bf4231d..HEAD -- docs/UWAGI-DO-SPECYFIKACJI.md docs/HOSTING.md
git grep -nE "/(Users|private)/" -- src tests e2e scripts CLAUDE.md README.md
git grep -n "from 'openmoji" -- src
```

Expected:
- The first command prints nothing: `ANALIZA.md` and `SPEC.md` are untouched.
- The second prints nothing, or only commits the orchestrator made to its own documents; none of them may be a commit of Tasks 1–35.
- The third prints nothing: no local path was committed.
- The fourth prints nothing: the app never imports `openmoji` (it is test data only in this stage).

- [ ] **Step 5: Clean tree and history**

Run: `git status --short`

Expected: no output.

Run: `git log --oneline bf4231d..HEAD`

Expected: newest first, the 34 commits of Tasks 35 down to 7 and 5 down to 1 (Tasks 6 and 36 only check), and at the bottom the commit `docs: add the Etap 2 plan (content, engine, storage)`. Commits of the orchestrator to its own documents may sit in between.

- [ ] **Step 6: Report, and stop for the tablet check**

SPEC §11 asks to stop after every stage and show how to check it on the tablet. Report:
- the quoted lines of Steps 1–3 (in particular the five simulation summary lines);
- every deviation from this plan, with the reason;
- for the owner: the checklist in `README.md`, section "Jak sprawdzić Etap 2 na tablecie" (the panel shows "Baza danych: działa (wersja 1)"; on the iPad also after restarting the app from its icon), and the open questions at the end of this plan.

---

## Interfaces Etap 3–7 build on

Later stages import these; they must not define them again.

Content (Part A):

```ts
// src/content/types.ts: every type of contracts.ts §1–2 (Content also has
// pictureConflicts: readonly (readonly [WordId, WordId])[], decision 15), plus:
export interface WordPicture { hexcode: ImageId; annotation: string; copies: 1 | 2 | 3 }

// src/content/index.ts
export const LEVEL_ORDER: readonly LevelId[]; // ['0', '1', '2', '2b', '3', '3b', '4', '5']
export function levelIndex(level: LevelId): number;
export function itemKindOf(id: ItemId): ItemKind; // throws Error('Unknown item id: …')
export function indexContent(content: Content): ContentIndex;

// src/content/graphemes.ts
export const MULTI_LETTER_GRAPHEMES: readonly string[];
export function toGraphemes(text: string): string[];
export function decodingViolations(text: string, known: ReadonlySet<string>): string[];
export const UNUSUAL_OPEN_SYLLABLES: Readonly<Record<string, string>>;
export function pronunciationWarnings(text: string): string[];
export function firstSoundOf(text: string): string | null;
export function asciiSlug(text: string): string;

// src/content/curriculum.ts
export const curriculum: Content;
export const wordPictures: ReadonlyMap<WordId, WordPicture>;

// src/content/phrases.ts
export type EnginePhraseKey =
  | 'phr:posluchaj'
  | 'phr:na_jaka_gloske_zaczyna_sie_to_slowo'
  | 'phr:to_jest_literka'
  | 'phr:jak'
  | 'phr:gdzie_jest'
  | 'phr:to_jest'
  | 'phr:to_sa'
  | 'phr:na_jaka_literke_zaczyna_sie_to_slowo'
  | 'phr:polacz_literki'
  | 'phr:uloz_to_slowo'
  | 'phr:przeczytaj_i_pokaz_obrazek';
export const ENGINE_PHRASES: Readonly<Record<EnginePhraseKey, string>>;
export const SCREEN_PHRASES: Readonly<Record<PhraseKey, string>>;
export const PHRASES: Readonly<Record<PhraseKey, string>>;
export function phraseTextViolations(text: string): string[];
```

Engine (Part B; all types in `src/engine/types.ts`):

```ts
// src/engine/session.ts: the session API the app calls
export type TodaySession = 'regular' | 'extra' | 'resume' | 'doneForToday';
export function sessionForToday(
  today: LocalDate,
  sessions: readonly SessionRecord[],
  settings: EngineSettings,
): TodaySession;
export function startSession(ctx: EngineContext, input: SessionStartInput): SessionState;
export function canResume(ctx: EngineContext, state: SessionState, today: LocalDate): boolean;
export function nextTask(ctx: EngineContext, state: SessionState, clock: SessionClock): NextTaskResult;
export function answerTask(ctx: EngineContext, state: SessionState, result: TaskResult): AnswerResult;
export function sessionRecordOf(state: SessionState, endedAt: EpochMs | null): SessionRecord;

// src/engine/params.ts
export const DEFAULT_ENGINE_PARAMS: EngineParams;
export function paramsProblems(p: EngineParams): string[];

// src/engine/leitner.ts
export function newProgress(id: ItemId, kind: ItemKind, today: LocalDate, by: 'engine' | 'parent', params: EngineParams): ItemProgress;
export function applyKnownLetters(progress: ProgressMap, known: readonly LetterId[], today: LocalDate, params: EngineParams): ProgressMap;
export function itemState(progress: ItemProgress | undefined, params: EngineParams): ItemState;

// src/engine/program.ts
export function programStatus(index: ContentIndex, progress: ProgressMap): ProgramStatus;
export function missingAudioForNextSteps(
  index: ContentIndex,
  progress: ProgressMap,
  audio: AudioAvailability,
  params: EngineParams,
  e0Done: boolean,
  steps: number,
): AudioNeed[];

// src/engine/stats.ts
export function e0Status(
  sessions: readonly SessionRecord[],
  params: EngineParams,
): { done: boolean; sessionsWithE0: number; accuracy: number | null };

// src/engine/rng.ts and src/engine/dates.ts
export function createRng(seedOrState: number): Rng;
export function addDays(date: LocalDate, days: number): LocalDate;
export function daysBetween(from: LocalDate, to: LocalDate): number;
```

What the app stores (the shapes are in `src/engine/types.ts`, all JSON-serializable):
- `ItemProgress`: one record per introduced item, keyed by `ItemId` (`ProgressMap` is the whole map). `answerTask` returns the changed records.
- `AttemptLog`: one entry per attempt, never per tap or drop: E6 logs the slot that decided the attempt (the first slot with a wrong tile, or the first slot when all are right), because `['sessionId', 'taskIndex', 'attemptNo']` is the key of the attempts store; `answerTask` throws on two entries with one `attemptNo` and returns the entries to append (decision 17). `startSession` needs at least the last `session.confusionWindowDays` (14) days.
- `SessionRecord`: one per session; `sessionRecordOf(state, null)` after every answer, `sessionRecordOf(state, endedAt)` at the end. `startSession` needs at least today's records and the last 3 that had E0 tasks.
- `SessionState`: the running session, saved after every `nextTask` and `answerTask`; after a reload it is used again only if `canResume` returns true.
- `EngineSettings`: `sessionLength`, `knownLetters`, `extraSessionDate`.

Storage (Part C; `src/storage/types.ts`): `Repository` = `open()` (never rejects; resolves to `DbStatus`), `getStatus()`/`subscribe()` (for `useSyncExternalStore`), `loadSnapshot(from)`, `commit(changeset)` (one transaction), `getRecording`/`putRecording`/`deleteRecording`/`listRecordingKeys` (recordings as `ArrayBuffer` + `mimeType`), `getMeta()`, `resetProgress()` (keeps settings and recordings, G22) and `close()`. `createIdbRepository()` is the app's repository (opened in `main.tsx`); the in-memory repository has the same behaviour for tests. `useDbStatus()` reads the status in React.

Next stages:
- **Etap 3 (audio)** implements `AudioAvailability` (`has(key)`, `isRecorded(key)`) over the bundled files and the parent's recordings, reads `PHRASES` from `src/content/phrases.ts` for generate-audio, and stores recordings through `putRecording`. With the default `audio.e4NeedsRecordedSyllable: true` (M4) every syllable, open or closed (M5), is introduced by an E4 demo made of parent recordings, so the whole MVP program needs 126 parent recordings: 23 phonemes (`ph:`) and 103 syllables (`syl:`, 88 open and 15 closed). A missing one stops the program at its step with `missingAudio` (the next step starts only after the current family is complete), and `missingAudioForNextSteps` lists what the current and the next step need. R1 counted the 15 closed syllables as optional; under M4 they are not (open question 8).
- **Etap 4 (exercise screens)** drives a session: `sessionForToday`, then `startSession` (or a stored state that passes `canResume`), then `nextTask(ctx, state, { activeMs })`, show the task, `answerTask`, `commit` the changes and the state, until `nextTask` returns `kind: 'end'`. `activeMs` counts visible time only (G25). It also copies the 87 OpenMoji SVGs of `wordPictures` at build time and adds the CC BY-SA 4.0 attribution (decision 31).
- **Etap 7 (parent panel)** shows `missingAudioForNextSteps` (G9), sets `knownLetters` (applied with `applyKnownLetters`, Z4) and allows an extra session by setting `extraSessionDate` to today (G16).

## Open questions for the owner

Defaults are in place for all of them; none blocks the implementation.

1. **Pace of the first month** (UWAGI decision 5: "skoryguj po pierwszych tygodniach z dzieckiem"). With the defaults, the simulated child who is right 85% of the time starts L (step 8) on day 15 in the median run (short sessions: day 21) and has started 11 of the 25 steps by day 30, up to D on level 3 (short sessions: 9 steps, up to T on level 2b). Level 5 starts at step 18. In Task 33's simulation (100 runs per row, counted from `DayReport.decision`) the gate is the main limit: of 3000 normal sessions, 1099 started a step, 494 continued a family and 1325 were refused by the gate (77 by the weak day, 5 by the brake). Is this pace intended? The knobs are `unlock.*` (within D5) and `pacing.*`; run `npm run simulate` after a change.
2. **E7 in the first month.** E7, the only real reading exercise, needs 3 available `e7Eligible` pictures (from level 2b: LUPA, MAMUTY, MAPA, MOTYLE) and, for a word of more than one part, the day after its first appearance. From word box 2 (`words.e7PreferredFromBox`) it is tried before E6, below box 2 after it; a one-part word (KOT, DOM) has only E7. In the same simulation E7 is rare in the first month: median 9 E7 tasks per 30-day run in normal sessions (6 runs without any) and 0 in short ones (96 runs without any); reading words introduced by day 30: median 9 and 3. Words come late because they wait for their letters (the first 3 E7 pictures need T and P, steps 9 and 10, which start after L, median day 15) and, by one day, for their last part (decision 36: with `words.delayDays` 0 there were 984 E7 tasks instead of 853). Should E7 start earlier? The knobs are `words.e7PreferredFromBox`, `words.delayDays` and the step order.
3. **Short first sessions and the ending task.** With few introduced items, the G15 spacing and the appearance caps leave nothing to plan, so early sessions can end after 2–5 tasks instead of repeating items more often (the same simulation, days 1–7: 104 of 700 normal and 201 of 700 short sessions had fewer than 5 tasks). Such a session still ends with an easy task when one can be built (decision 37). None can be built on days 1–2 (only A, then A and the new U) or when no letter or syllable without an error in the session can appear (an item with an error is not easy, G15). With a child who is right 60% of the time, 1833 of 3000 sessions end without the easy task (200 of them on days 1–2). Accept, or allow more repetitions in the first days, or another kind of final success when no item is error-free?
4. **Check with the child before release** (comments in `curriculum.ts`): RYBA and REKINY never share an E7 task (`pictureConflicts`, decision 15; is any other pair of pictures ambiguous for the child?); the `e7Eligible` flags of LUPA, MAMUTY, LOKOMOTYWA, NUTY, SOK, TULIPANY, JAJO, MEDUZA, PARASOLE and TELEFONY (true) and of PALETA, AWOKADO, ZUPA and JAGODY (false); whether the child knows LUPA, MEDUZA, AWOKADO, MAMUTY and KOALA, and the cue words UFO, INDYK, ELF, IGŁA, OSIOŁ and ARBUZ.
5. **Content defaults and engine departures.** The vowel order A U I O E Y (decision 5), Y without a cue word (decision 4), LALA left out (decision 3). Four engine rules are narrower or wider than D5 and UWAGI say; each is one parameter, measured in decisions 33–36: the correct position may repeat once (`session.maxSamePositionInRow` = 2; G13 says never), A, U and I start without the D5 gate (`unlock.bootstrapLetters` = 3; 2 is the minimum, and with 2 short sessions met the criterion in 94 of 100 runs), the brake counts only answered letters and syllables (`brake.kinds`; G6 says every introduced item), and a word becomes available the day after its last part (`words.delayDays` = 1; G7 says at once). Keep them?
6. **Database name** `czytam-z-sowka`: it can never change after the first release (decision 20).
7. **Real iPad:** the "Baza danych" row was checked in Playwright's WebKit only. The README checklist asks for a check on the iPad, from the installed icon.
8. **Recording burden.** Under M4 the whole MVP program needs 126 parent recordings (23 phonemes, 88 open and 15 closed syllables), not R1's 111: the closed-syllable steps (18 and 21) do not start until KOT, DOM, … and NAN, WER, … are recorded. Keep M4 for closed syllables too (default), or let generated files stand in for them? Today the only switch is `audio.e4NeedsRecordedSyllable`, which covers all syllables.

## Not in Etap 2

- Audio playback, recording and generate-audio (Etap 3). The engine only reads `AudioAvailability`.
- Export and import (Etap 3, decision 7).
- Exercise screens, measuring active time, the session flow in the UI, copying the SVGs and the OpenMoji attribution (Etap 4–5).
- The parent gate and the full parent panel (Etap 7).

## Self-review

**Spec coverage** (SPEC §11 "Etap 2", every Etap 2 item of `docs/UWAGI-DO-SPECYFIKACJI.md`, and the engine parts of the other items):

| Requirement | Source | Tasks | Proved by |
|---|---|---|---|
| `curriculum.ts` with levels 0–5, as data | SPEC §6, §11 | 2, 4 | `tests/content/curriculum.test.ts` |
| Decodability validation test that prints the violations | SPEC §6, §11 | 3, 4 | `curriculum.test.ts`: every check collects all violations and compares the list with `[]` |
| Engine: Leitner | SPEC §5.3, §11 | 12 | `tests/engine/leitner.test.ts` |
| Engine: choice of items | SPEC §5.3, §11 | 15, 22, 23 | `program.test.ts`, `planner.test.ts`, `candidates.test.ts` |
| Engine: building the session | SPEC §5.1, §11 | 19–24 | `sessionStart`, `sessionAnswer`, `block`, `planner`, `candidates`, `session` tests |
| Engine: distractors | SPEC §4, §5.3, §11 | 17 | `distractors.test.ts` |
| Unit tests with a fixed RNG and date | SPEC §5.3, §11 | 8, 9, 10 | `rng.test.ts`, `dates.test.ts`; every engine test injects `TODAY` and seeds |
| IndexedDB storage and migrations | SPEC §8, §11 | 26–30 | `tests/storage/*.test.ts` (fake-indexeddb): migration from empty, synthetic v1 → v2 keeps data, failing step rolls back, reconnect and retry |
| Storage works in real engines | R2 | 31 | `e2e/start.spec.ts`: `db-status` shows `działa (wersja 1)` in Chromium and WebKit |
| `npm test` green; 30-day simulation of a child at 85% | SPEC §11 criterion | 32, 33, 36 | `tests/simulation/simulation.test.ts` in `npm test` |
| "Etap 2, symulacja 30 dni": at most one new step a day, no unlock before the G6 conditions, vowels + M + L at 85%; at 60% no new step after ≥ 5 answers below 60% | UWAGI criteria | 32, 33 | five rows of 100 seeded runs; the 60% clause by the p = 0.60 row with the gate at 60%, which reports 44 violations with the weak-day rule removed (Task 33); `checks.test.ts` proves each check can fail. The gate's 2-day condition is reached only at p = 0.60: removed from the engine, it gives 13 violations in the row with the gate at 60% and 1 in p = 0.60 normal, none at p = 0.85 |
| G1 graphemes, applied to every displayed string | UWAGI G1 | 3, 4, 25, 32, 34 | `graphemes.test.ts` (SZAFA, CZAPKA, RZEKA, MUCHA, DZWON rejected on level 5), `curriculum.test.ts`, `invariants.ts`, `checks.ts`, both property tests |
| G2 soft "i"; pronunciation warnings | UWAGI G2 | 3, 4 | `graphemes.test.ts`, `curriculum.test.ts` ("has no pronunciation traps") |
| G3 `cue` and `reading` roles; a key word per letter; Y without a picture; E3 cue words only with a known first grapheme and a matching first sound | UWAGI G3 | 2, 4, 14, 16, 32 | `index.test.ts` (`e3CueWords`), `curriculum.test.ts` ("never displays a cue word…"), `prompts.test.ts` (E1), `checks.ts` (no cue word on screen) |
| G4 exercises by available content (E4, E5, E6, E7 rules); every MVP reading word gets an exercise and every `e7Eligible` word E7 | UWAGI G4 | 4, 16, 17, 18 | `curriculum.test.ts` "coverage per level (G4)", `eligibility.test.ts`, `taskBuilder.test.ts` ("builds a task for every reading word, E7 for every e7Eligible one (DOM has only E7)") |
| G5 Leitner day ledger, derived state | UWAGI G5 | 12, 32 | `leitner.test.ts` ("1: five correct answers on the intro day give box 1, due tomorrow", …), the simulation's G5 watch |
| G6 unlock rule, brake, weak day (also no first words after a weak start or the brake), extra session = reviews only | UWAGI G6, decision 5 | 7, 15, 23, 24, 25, 33 | `program.test.ts`, `session.test.ts`, `candidates.test.ts`; the simulation for the gate, the brake and the weak day (regular sessions only); extra sessions also by the property test's invariant (Task 25). Departures: decisions 34 and 35 |
| G7 introduction sequence; consonant + family as one step; 2–3 syllables per session; words available by themselves (the day after their last part, decision 36); known letters; the first step not yet introduced | UWAGI G7 | 4, 12, 15 | `curriculum.test.ts`, `program.test.ts`, `leitner.test.ts` (`applyKnownLetters`) |
| G8 cold start: warm-up fallback, distractors only from known items, short early sessions, soft variety rule, E0 side path with an end, E3 from level 1 | UWAGI G8 | 13, 16, 17, 22, 23, 24 | `stats.test.ts` (`e0Status`), `eligibility.test.ts`, `distractors.test.ts` ("has no distractor for the first vowel"), `planner.test.ts`, `session.test.ts` |
| G9 (engine part): never plan a task without its audio; `needsParent`; recordings needed for the current and the next step | UWAGI G9 | 14, 15, 18, 24 | `prompts.test.ts` (`requiredAudio`, `canPlay`), `program.test.ts` (`missingAudioForNextSteps`), `taskBuilder.test.ts`, `session.test.ts` |
| G10 E4 demo: slide for continuants, syllable only for stops | UWAGI G10 | 4, 14 | `curriculum.test.ts` (continuants), `prompts.test.ts` |
| G11 syllable lists as data; no consonant clusters; manual splits that join back; AUTO only a cue word | UWAGI G11 | 4 | `curriculum.test.ts` |
| G12 uppercase only; C and G not adjacent and not distractors for each other until both are mastered | UWAGI G12, decision 4 | 4, 17, 26 | `curriculum.test.ts`, `distractors.test.ts`; `Settings` has no `letterCase` |
| G13 E7 distractors (a matching first grapheme or syllable whenever the curriculum has one, never the same picture or stem); plurals; the correct position at most 2 tasks in a row (decision 33) | UWAGI G13 | 4, 17, 18, 22, 25, 32 | `curriculum.test.ts` (pictures and stems), `distractors.test.ts`, `planner.test.ts` (`blockedCorrectIndex`), `taskBuilder.test.ts`, `invariants.ts`, `checks.ts` |
| G14 unambiguous pictures; PUMA, LAS, LATO and EKRAN replaced; `e7Eligible`; RYBA and REKINY never pictures of one E7 task (`pictureConflicts`) | UWAGI G14 | 2, 4, 17, 32 | `curriculum.test.ts` (OpenMoji 17.0.0 data, picture conflicts), `distractors.test.ts` ("never puts two words of a picture conflict in one task (G14)"), `checks.ts` |
| G15 in-session limits; out after 2 errors and an easy next task; warm-up order; confusions from 14 days | UWAGI G15 | 13, 20, 22, 23, 32 | `stats.test.ts`, `sessionAnswer.test.ts`, `planner.test.ts`, `candidates.test.ts`, `checks.ts` |
| G16 `extraSessionDate`; exercise-to-item table; `phoneme` kind; `knownLetters` applied once; session and letter stickers; `masteredAt` once; recordings as `ArrayBuffer` + `mimeType` + `durationMs`; schema version | UWAGI G16 | 2, 7, 12, 16, 19, 20, 26, 27 | `eligibility.test.ts`, `leitner.test.ts`, `sessionStart.test.ts`, `sessionAnswer.test.ts`, `types.test.ts`, `migrations.test.ts` |
| G19 (engine part): prompts as sequences of audio keys; phrase texts pass the G19 rule; `number: 'sg' \| 'pl'` | UWAGI G19 | 2, 5, 14 | `phrases.test.ts` (the 9 negative examples), `prompts.test.ts` |
| G21 (engine part): audio keys by convention and `requiredAudio` list every file a task needs | UWAGI G21 | 2, 14 | `prompts.test.ts`; playback and precaching are Etap 3 |
| G22 (storage part): resetting progress keeps recordings and settings | UWAGI G22 | 26, 28, 30 | `idbRepository.test.ts`, `memoryRepository.test.ts` |
| G23 (engine part): no Web Speech fallback, a task without audio is not planned | UWAGI G23 | 18, 24 | `taskBuilder.test.ts`, `session.test.ts` |
| G25 (engine part): active time, time limit, ending task, an unfinished session resumes the same day | UWAGI G25 | 19, 20, 24 | `sessionStart.test.ts`, `session.test.ts` ("nextTask: time (G25)") |
| The session always ends with an easy task, also when the material runs out (exceptions: days 1–2, and no letter or syllable without an error in the session that can appear; decision 37) | SPEC §5.1 pt 5 | 22, 24, 25 | `planner.test.ts` (`planEnding`), `session.test.ts` ("ends with an easy task when the material runs out (SPEC §5.1)"), `sessionProperty.test.ts` |
| `AttemptLog` (SPEC §8, amended): one entry per attempt, the key of the attempts store | SPEC §8, decision 17 | 7, 20, 27 | `sessionAnswer.test.ts` ("throws when two attempts share an attemptNo (one entry per attempt)"), `migrations.test.ts` (the v1 key path) |
| G27 (engine part): a task is one target; at most 4 practice types (soft) | UWAGI G27 | 7, 22 | `planner.test.ts` |
| G29 (engine part): E6 tiles with repeated syllables and one extra tile from box 2; one-syllable words skip E6 | UWAGI G29 | 16, 17, 18 | `eligibility.test.ts`, `distractors.test.ts`, `taskBuilder.test.ts` |
| M5 closed syllables introduced by E4 (open part + final letter) | UWAGI M5 | 4, 14, 15 | `curriculum.test.ts`, `prompts.test.ts`, `program.test.ts` |
| M6 end of the adventure | UWAGI M6 | 15 | `program.test.ts` ("reports the end of the adventure (M6)", "refuses at the end of the adventure (M6)") |
| Decision 4 (uppercase only) | UWAGI | 4, 26 | defaults table; no case setting anywhere |
| Decision 5 (pace) | UWAGI | 7, 15, 33 | `params.test.ts`, `program.test.ts`, the simulation |
| 13.4 as a property-based test on random progress states | UWAGI criteria | 25, 34 | `sessionProperty.test.ts`, `decodable.property.test.ts` |
| 13.5 new letter only after the §5.2/G6 condition, at most one new element per session | SPEC §13 | 15, 24, 33 | `program.test.ts`, `session.test.ts`, the simulation |
| 13.3 (engine part): the session ends by itself at its active-time limit, with a unit test; a second session that day only reviews | UWAGI criteria | 15, 19, 23, 24 | `session.test.ts` ("nextTask: time (G25) …", "reviews only: no new material, no first words, no box moves …"), `program.test.ts` ("refuses an extra session first …"), `sessionStart.test.ts` ("sessionForToday (G16, G25) …") |
| 13.7 and M4 (engine part): phonemes and E4 syllables only from parent recordings; no task is planned without its audio | UWAGI criteria, M4 | 14, 15, 18, 24 | `prompts.test.ts` ("E4: demo syllables recorded only (M4) …", "requiredAudio (13.7) …"), `taskBuilder.test.ts` ("is not built without the recorded syllable (M4)"), `program.test.ts` ("stops the family at the first syllable whose E4 cannot be played"), `session.test.ts` ("ends at task 0 with needsParent when nothing can be played (G9)") |

**Placeholder scan.** No "TBD", "TODO", "implement later", "fill in" or "similar to Task N" in the plan; every code step shows the complete file or the exact replacement.

**Type consistency.** One source of truth per name: content types in `src/content/types.ts` (Task 2), engine types in `src/engine/types.ts` (Task 7), storage types in `src/storage/types.ts` (Task 26). The whole-plan replay compiled (`tsc -b`) and linted the tree after each part, and every test passed.

**Privacy.** The plan and its code contain no absolute local paths, no e-mail addresses and no names of the family; the worktree is named only as `.worktrees/feat-content-engine`.
