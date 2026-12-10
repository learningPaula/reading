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
