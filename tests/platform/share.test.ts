import { describe, expect, it, vi } from 'vitest';
import { shareOrDownload } from '../../src/platform/share';

const file = new File(['{}'], 'kopia.json', { type: 'application/json' });

describe('shareOrDownload', () => {
  it('uses the share sheet when it takes files', async () => {
    const share = vi.fn(() => Promise.resolve());
    await expect(shareOrDownload(file, { share, canShare: () => true })).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
  });

  it('reports a cancelled share sheet', async () => {
    const share = vi.fn(() => Promise.reject(new DOMException('x', 'AbortError')));
    await expect(shareOrDownload(file, { share, canShare: () => true })).resolves.toBe('cancelled');
  });

  it('downloads when files cannot be shared', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await expect(shareOrDownload(file, { share: vi.fn(), canShare: () => false })).resolves.toBe(
      'downloaded',
    );
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
