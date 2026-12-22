import { detectPlatform } from './platform';

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

type ShareNavigator = Pick<Navigator, 'share' | 'userAgent' | 'maxTouchPoints'> & {
  canShare?: (data: ShareData) => boolean;
};

/**
 * Hands a file to the parent: the share sheet on an iPad ("Zachowaj w Plikach", AirDrop, mail; Web
 * Share API from iOS 15), a download elsewhere. Not the share sheet of Chrome: canShare() accepts
 * any file there, but share() then refuses every type outside its list, .json among them. When the
 * sheet refuses, the file is downloaded too: a backup must never end with an error message only.
 * Call it from a tap: share() needs user activation.
 */
export async function shareOrDownload(
  file: File,
  nav: ShareNavigator = navigator,
  doc: Document = document,
): Promise<ShareOutcome> {
  const data: ShareData = { files: [file] };
  if (
    detectPlatform(nav) === 'ios' &&
    typeof nav.share === 'function' &&
    nav.canShare?.(data) === true
  ) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const link = doc.createElement('a');
  link.href = url;
  link.download = file.name;
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
  return 'downloaded';
}
