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
