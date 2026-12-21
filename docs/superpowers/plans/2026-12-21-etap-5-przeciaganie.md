# Etap 5 – przeciąganie i „zjeżdżalnia”: plan

**Goal:** SPEC §11 Etap 5. All eight exercises already run by taps (Etap 4, G24); this stage adds dragging in E6 and the E4 slide.

## Decisions (defaults; the owner did not answer)

1. **Own pointer hook, not dnd-kit.** Both were built as prototypes and driven by real touch events in Chromium: +1.0 KB against +33.1 KB gzip; `@dnd-kit/react` at 4 px loses taps with a wobble of 5 px or more and ignores the finger while a palm rests on the screen.
2. **Tap and drag are equal** in E6. Drag starts at 10 px; a press that never got 24 px away is a tap.
3. **A drop is judged against the slot it lands on**, in any order. Beside the slots, cancelled or paused = no answer. After two errors only the pulsing tile, into its own slot.
4. **E4 is driven by the sounds** (`task.demo`), one beat per key; stops slide in silence first. No dragging in E4 (ANALIZA §4). Reduced motion: no slide, no waiting for it.
5. **At most 4 tiles in E6** (`words.e6MaxTiles`), so LOKOMOTYWA starts with E7.

## File map

- `src/session/taskMachine.ts` – `buildDrop` next to `buildTap`.
- `src/screens/session/usePointerDrag.ts` – press, drag, tap, cancel; `dropTarget.ts` – which slot (pure).
- `src/screens/session/BuildWord.tsx`, `Blend.tsx`, `exercises.module.css`; `Exercise.tsx` – preload.
- `src/engine/` – `e6MaxTiles` in params, eligibility, task builder, extra tile.
- Tests: `tests/screens/{BuildWord,Blend,dropTarget}.test.*`, `tests/session/taskMachine.test.ts`, `tests/engine/*`, `e2e/drag.spec.ts` (touch by CDP in Chromium, mouse in WebKit).

## Not verifiable here

A finger drag in WebKit: Playwright has no touch drag there. It is on the README checklist for the iPad.
