import { afterEach, describe, expect, it } from 'vitest';
import { installGestureGuards } from '../../src/platform/gestures';

function dispatch(target: EventTarget, type: string, extra: Record<string, unknown> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries(extra)) {
    Object.defineProperty(event, key, { value });
  }
  target.dispatchEvent(event);
  return event;
}

describe('installGestureGuards', () => {
  let uninstall: (() => void) | undefined;
  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    document.body.innerHTML = '';
  });

  it('blocks Safari pinch gestures', () => {
    uninstall = installGestureGuards(document);
    expect(dispatch(document.body, 'gesturestart').defaultPrevented).toBe(true);
    expect(dispatch(document.body, 'gesturechange').defaultPrevented).toBe(true);
  });

  it('blocks multi-touch moves but keeps single-finger moves', () => {
    uninstall = installGestureGuards(document);
    expect(dispatch(document.body, 'touchmove', { touches: [{}, {}] }).defaultPrevented).toBe(true);
    expect(dispatch(document.body, 'touchmove', { touches: [{}] }).defaultPrevented).toBe(false);
  });

  it('blocks long-press menu, selection, drag and double-tap zoom outside editable fields', () => {
    uninstall = installGestureGuards(document);
    const div = document.createElement('div');
    document.body.append(div);
    expect(dispatch(div, 'contextmenu').defaultPrevented).toBe(true);
    expect(dispatch(div, 'selectstart').defaultPrevented).toBe(true);
    expect(dispatch(div, 'dragstart').defaultPrevented).toBe(true);
    expect(dispatch(div, 'dblclick').defaultPrevented).toBe(true);
  });

  it('keeps native behaviour inside inputs so the parent can type and paste', () => {
    uninstall = installGestureGuards(document);
    const input = document.createElement('input');
    document.body.append(input);
    expect(dispatch(input, 'contextmenu').defaultPrevented).toBe(false);
    expect(dispatch(input, 'selectstart').defaultPrevented).toBe(false);
  });

  it('removes every listener on uninstall', () => {
    installGestureGuards(document)();
    expect(dispatch(document.body, 'gesturestart').defaultPrevented).toBe(false);
    expect(dispatch(document.body, 'contextmenu').defaultPrevented).toBe(false);
  });
});
