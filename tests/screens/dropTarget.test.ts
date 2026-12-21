import { describe, expect, it } from 'vitest';
import { dropTarget } from '../../src/screens/session/dropTarget';

const rect = (left: number, top: number, size = 100) => ({
  left,
  top,
  right: left + size,
  bottom: top + size,
});
const slots = [rect(0, 0), rect(124, 0)];
const FAR = { x: 1000, y: 1000 };

describe('dropTarget', () => {
  it('takes the slot the tile covers most', () => {
    expect(dropTarget(rect(40, 0), FAR, slots)).toBe(0);
    expect(dropTarget(rect(80, 0), FAR, slots)).toBe(1);
  });
  it('is generous: a fifth of the slot, or the finger just outside it, is enough', () => {
    expect(dropTarget(rect(124, 78), FAR, slots)).toBe(1);
    expect(dropTarget(rect(124, 85), FAR, slots)).toBeNull();
    expect(dropTarget(rect(300, 300), { x: 50, y: 110 }, slots)).toBe(0);
  });
  it('what the child sees counts: a finger in the gap or at the edge does not move the tile', () => {
    // tile mostly on slot 0, the finger 4 px before slot 1 and then just inside it
    expect(dropTarget(rect(20, 0), { x: 120, y: 50 }, slots)).toBe(0);
    expect(dropTarget(rect(30, 0), { x: 126, y: 50 }, slots)).toBe(0);
  });
  it('the finger decides when the tile covers two slots', () => {
    expect(dropTarget(rect(66, 0), { x: 90, y: 50 }, slots)).toBe(0);
  });
  it('never takes a filled slot', () => {
    expect(dropTarget(rect(0, 0), { x: 50, y: 50 }, [null, rect(124, 0)])).toBeNull();
  });
});
