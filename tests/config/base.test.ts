import { describe, expect, it } from 'vitest';
import { normalizeBase } from '../../src/config/base';

describe('normalizeBase', () => {
  it.each([
    [undefined, '/'],
    ['', '/'],
    ['/', '/'],
    ['//', '/'],
    ['czytanie', '/czytanie/'],
    ['/czytanie', '/czytanie/'],
    ['/czytanie/', '/czytanie/'],
    [' /czytanie ', '/czytanie/'],
    ['/a/b', '/a/b/'],
  ])('normalizeBase(%j) returns %j', (input, expected) => {
    expect(normalizeBase(input)).toBe(expected);
  });
});
