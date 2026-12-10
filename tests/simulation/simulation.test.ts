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
