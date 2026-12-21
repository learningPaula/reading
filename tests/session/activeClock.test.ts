import { describe, expect, it, vi } from 'vitest';
import { createActiveClock } from '../../src/session/activeClock';

function fakeDoc(visible = true) {
  const target = new EventTarget();
  const doc = {
    visibilityState: visible ? ('visible' as DocumentVisibilityState) : 'hidden',
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    set(state: DocumentVisibilityState) {
      this.visibilityState = state;
      target.dispatchEvent(new Event('visibilitychange'));
    },
  };
  return doc;
}

describe('createActiveClock', () => {
  it('counts on from the stored active time while visible', () => {
    let now = 1000;
    const clock = createActiveClock({ startMs: 5000, now: () => now, doc: fakeDoc() });
    now += 2500;
    expect(clock.activeMs()).toBe(7500);
    expect(clock.running()).toBe(true);
  });

  it('stops when the page is hidden and waits for resume() after it comes back', () => {
    let now = 0;
    const doc = fakeDoc();
    const onHidden = vi.fn();
    const clock = createActiveClock({ startMs: 0, now: () => now, doc, onHidden });
    now = 1000;
    doc.set('hidden');
    expect(onHidden).toHaveBeenCalledTimes(1);
    now = 60_000;
    doc.set('visible');
    now = 70_000;
    expect(clock.activeMs()).toBe(1000);
    clock.resume();
    now = 71_000;
    expect(clock.activeMs()).toBe(2000);
  });

  it('pause() and dispose() stop counting; a clock created hidden waits for resume()', () => {
    let now = 0;
    const doc = fakeDoc(false);
    const clock = createActiveClock({ startMs: 0, now: () => now, doc });
    now = 500;
    expect(clock.activeMs()).toBe(0);
    doc.visibilityState = 'visible';
    clock.resume();
    now = 800;
    clock.pause();
    now = 2000;
    expect(clock.activeMs()).toBe(300);
    clock.resume();
    now = 2100;
    clock.dispose();
    now = 9000;
    expect(clock.activeMs()).toBe(400);
  });

  it('created on a hidden page it is paused and says so', () => {
    const doc = fakeDoc(false);
    const onHidden = vi.fn();
    let now = 0;
    const clock = createActiveClock({ startMs: 5, now: () => now, doc, onHidden });
    expect(onHidden).toHaveBeenCalledTimes(1);
    now = 1000;
    expect(clock.activeMs()).toBe(5);
    doc.set('visible');
    clock.resume();
    now = 1500;
    expect(clock.activeMs()).toBe(505);
  });
});
