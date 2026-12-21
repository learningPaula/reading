import { programStatus } from './program';
import type { ContentIndex, ItemId, ProgressMap, StepId, SyllableId } from './types';

/** One island of the adventure map (SPEC §3.2): one program step. */
export interface MapIsland {
  step: StepId;
  /** What the child met there (the letter; a syllable in a closed step); null = "?". */
  label: string | null;
  /** Earned for good: like the letter sticker it stays when the item drops a box later. */
  won: boolean;
}

export interface AdventureMap {
  islands: readonly MapIsland[];
  /** Index of the island where the child is now; null at the end of the adventure. */
  here: number | null;
  /** M6: every step of the program was introduced. */
  complete: boolean;
}

/**
 * The map as it is before today's session. An island is won with `masteredAt` (never cleared), not
 * with the derived state "mastered", which a bad day takes away: the map never punishes. The
 * child stands on the step in progress, else on the last one finished: a letter not met yet is
 * only "?", because it may still be days away.
 */
export function adventureMap(index: ContentIndex, progress: ProgressMap): AdventureMap {
  const { steps, nextStep, continuation, adventureComplete } = programStatus(index, progress);
  const once = (id: ItemId): boolean => typeof progress[id]?.masteredAt === 'string';
  const islands = steps.map(({ step, introducedSyllables }, i): MapIsland => {
    const last = adventureComplete && i === steps.length - 1;
    if (step.letter !== null) {
      const met = progress[step.letter] !== undefined;
      const glyph = index.letters.get(step.letter)?.glyph ?? null;
      return { step: step.id, label: met ? glyph : null, won: last || once(step.letter) };
    }
    const shown = closedLabel(index, introducedSyllables);
    return { step: step.id, label: shown, won: last || step.syllables.every(once) };
  });
  const next = nextStep === null ? -1 : steps.indexOf(nextStep);
  const here = nextStep === null ? null : continuation ? next : Math.max(0, next - 1);
  return { islands, here, complete: adventureComplete };
}

/** A closed step has no letter: it shows its first syllable that is also a word (KOT), or the first. */
function closedLabel(index: ContentIndex, syllables: readonly SyllableId[]): string | null {
  const texts = syllables.flatMap((id) => index.syllables.get(id)?.text ?? []);
  const words = new Set(index.content.words.filter((w) => w.role === 'reading').map((w) => w.text));
  return texts.find((text) => words.has(text)) ?? texts[0] ?? null;
}
