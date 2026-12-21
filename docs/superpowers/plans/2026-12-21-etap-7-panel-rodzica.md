# Etap 7 – panel rodzica: plan

**Goal:** SPEC §11 Etap 7 (§3.5): the gate, progress with confusions, settings, export/import, About. Recordings and backup exist since Etap 3.

## Decisions (defaults; the owner may change them)

1. **Gate (decision 8, G31):** after the 3 s hold a number written as a word in small letters („sześć”), six answers as digits. Every numeral has a letter outside the MVP. A wrong answer locks the gate for 30 s, also after leaving it, and brings a new question. Silent; the child leaves with the house button; after 60 s without an answer it returns to Start.
2. **Tabs:** Postęp (first), Nagrania, Ustawienia, Kopia zapasowa, O aplikacji. When ▶ asked for recordings, the panel opens on Nagrania. The panel closes when the app was hidden for more than 5 minutes.
3. **Progress is computed** (`src/engine/progressReport.ts`): state, last 10 first tries from the log (the engine itself keeps only 5), the two most frequent confusions of the engine's window, six weeks of sessions. Syllables: only the ones already met.
4. **Known letters (Z4)** are stored as a setting and enter the progress when the next new session is stored. Until then a mark can be taken back; letters already in the program cannot be changed.
5. **Every setting is stored at once** through `updateSettings()`, one change at a time, so two parts of the panel cannot overwrite each other. Volume 20–100%: the child depends on the instructions.
6. **Reset** needs two steps, names the album and the map, and offers a backup first. Recordings, settings and known letters stay.
7. **Hidden:** the letter-case switch (Z5, decision 4) and personal words (G30), both after the MVP.

## File map

- `src/screens/parent/{ParentGate,ProgressPanel,SettingsPanel}.tsx`, `gateQuestion.ts`, `ParentScreen.tsx` (tabs), `src/app/App.tsx` (gate, lock time, closing after a long absence).
- `src/session/settings.ts`, `src/session/runner.ts` (`withKnownLetters`), `src/engine/progressReport.ts`, `src/storage/types.ts` (`normalizeSettings` repairs a damaged record).
- Tests: `tests/screens/{ParentGate,SettingsPanel}.test.tsx`, `tests/engine/progressReport.test.ts`, `tests/session/runner.test.ts`, `e2e/parent.spec.ts`; `tests/gate.helper.ts` and `openParentPanel()` in `e2e/helpers.ts` pass the gate.
