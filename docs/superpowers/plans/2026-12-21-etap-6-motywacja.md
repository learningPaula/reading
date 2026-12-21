# Etap 6 – motywacja: plan

**Goal:** SPEC §11 Etap 6: the mascot with four moods, the sticker album, the adventure map. Plus the owner's request of 2026-12-21: the mascot is a long, slim grey plush cat instead of the owl.

## Decisions (defaults; the owner may change them)

1. **The cat** is our own SVG (`src/ui/Mascot.tsx`), full length or looking out from the bottom edge (`pose="peek"`). One drawing; CSS turns the paws and picks the eyes and mouth, so a mood survives reduced motion. App name `Czytam z Kotkiem`, short name `Kotek`. Database, backup format and package names keep `sowka`: data depends on them.
2. **Moods:** waving = greeting, pause screen, album, „Do jutra!”; thinking = after a wrong answer and with a hint (2.6 s, never carried into the next task); happy as before.
3. **The album is derived**, not stored (`src/engine/album.ts`): one sticker per (day, kind) whose sessions are all closed, letters by `masteredAt`. No migration; old records count; backup and album cannot disagree.
4. **Sticker n is entry n of a frozen list** (`src/content/stickers.ts`): 72 OpenMoji pictures the app ships anyway, then the same with a gold and a rainbow edge (216 sessions).
5. **One island per program step** (25). Won = `masteredAt`, never the derived state: 92% of simulated children lose the state at least once in 30 days. The child stands on the step in progress, else on the last finished one.
6. **The map is the opening of the session**, not a separate screen: it shares the pause, the lock and the new-day logic. It goes on by itself 2.5 s after the greeting; ▶ and the pulsing island only shorten it, so no new instruction is needed. Not on a resumed session, not with `showMap: false`. The first task is planned before the map: without recordings the child sees no map.
7. **The reward** hands over the sticker, then one per mastered letter, each flying into the album. Letters mastered in a session that was left before its reward are named by the next one.
8. **▶ on a finished day opens the album** (SPEC §3.1). It closes when the app is hidden.

## File map

- `src/engine/{adventureMap,album}.ts`, `src/content/stickers.ts`, `src/session/runner.ts` (`map`, `sticker()`, `newLetters()`, `loadAlbum()`).
- `src/screens/session/{AdventureMap.tsx,mapLayout.ts,SessionScreen.tsx}`, `src/screens/album/AlbumScreen.tsx`, `src/screens/reward/RewardScreen.tsx`, `src/ui/{Mascot,Sticker}.tsx`.
- Tests: `tests/engine/{adventureMap,album}.test.ts`, `tests/content/stickers.test.ts`, `tests/simulation` (`mapViolations`), `tests/screens/{AlbumScreen,RewardScreen,SessionLifecycle,mapLayout}.test.*`, `tests/ui/Mascot.test.tsx`, `e2e/motivation.spec.ts`.
