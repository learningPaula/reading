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
      false,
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
    const block = makeBlock(
      INDEX,
      PARAMS,
      decision('letter:m', 'syl:ma', 'syl:mo'),
      'short',
      false,
    );
    expect(show(block.queue)).toEqual(['+m', '+ma', 'm', '+mo', 'ma', 'mo']);
  });

  it('practises a vowel 3 times', () => {
    expect(show(makeBlock(INDEX, PARAMS, decision('letter:a'), 'normal', false).queue)).toEqual([
      '+a',
      'a',
      'a',
      'a',
    ]);
  });

  it('continues a family with 2 practice tasks per syllable', () => {
    const block = makeBlock(INDEX, PARAMS, decision('syl:mi', 'syl:me', 'syl:my'), 'normal', false);
    expect(show(block.queue)).toEqual(['+mi', '+me', 'mi', '+my', 'me', 'my', 'mi', 'me', 'my']);
  });

  it('keeps intro + practice within maxAppearancesNew', () => {
    const params = { ...PARAMS, session: { ...PARAMS.session, maxAppearancesNew: 2 } };
    expect(show(makeBlock(INDEX, params, decision('letter:a'), 'normal', false).queue)).toEqual([
      '+a',
      'a',
    ]);
  });
});
