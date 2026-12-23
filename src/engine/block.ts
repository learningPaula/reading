import { isLetterId, isSmallId } from './ids';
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
 * item has its practice count (pacing.practice by kind, capped so that intro + practice stay within
 * maxAppearancesNew); cut to pacing.blockMaxTasks.
 */
export function makeBlock(
  index: ContentIndex,
  params: EngineParams,
  decision: StartDecision,
  length: SessionLength,
): NewBlock {
  const { practice } = params.pacing;
  const practiceOf = (id: ItemId): number => {
    if (isSmallId(id)) return practice.small;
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
