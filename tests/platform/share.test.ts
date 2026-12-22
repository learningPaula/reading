import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shareOrDownload } from '../../src/platform/share';

const file = new File(['{}'], 'kopia.json', { type: 'application/json' });
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 };
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 14; K) Chrome/140', maxTouchPoints: 5 };
const refusing = (name: string) =>
  vi.fn(() => Promise.reject(new DOMException('Permission denied', name)));

describe('shareOrDownload', () => {
  let download: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });
  afterEach(() => {
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('uses the share sheet of the iPad', async () => {
    const share = vi.fn(() => Promise.resolve());
    const nav = { ...IPAD, share, canShare: () => true };
    await expect(shareOrDownload(file, nav)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
    expect(download).not.toHaveBeenCalled();
  });

  it('reports a cancelled share sheet', async () => {
    const nav = { ...IPAD, share: refusing('AbortError'), canShare: () => true };
    await expect(shareOrDownload(file, nav)).resolves.toBe('cancelled');
    expect(download).not.toHaveBeenCalled();
  });

  it('downloads when the share sheet refuses for any other reason', async () => {
    const nav = { ...IPAD, share: refusing('NotAllowedError'), canShare: () => true };
    await expect(shareOrDownload(file, nav)).resolves.toBe('downloaded');
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('downloads when files cannot be shared', async () => {
    const nav = { ...IPAD, share: vi.fn(), canShare: () => false };
    await expect(shareOrDownload(file, nav)).resolves.toBe('downloaded');
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('always downloads on Android: Chrome says it can share a .json file and then refuses', async () => {
    const share = refusing('NotAllowedError');
    const nav = { ...ANDROID, share, canShare: () => true };
    await expect(shareOrDownload(file, nav)).resolves.toBe('downloaded');
    expect(share).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledTimes(1);
  });
});
