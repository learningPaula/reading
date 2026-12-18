export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

type ShareNavigator = Pick<Navigator, 'share'> & { canShare?: (data: ShareData) => boolean };

/**
 * Hands a file to the parent: the system share sheet where it can take files (iPad: "Zapisz w
 * Plikach", AirDrop, mail; Web Share API from iOS 15), else a download. Call it from a tap: share()
 * needs user activation. Throws when sharing fails for another reason than the parent cancelling.
 */
export async function shareOrDownload(
  file: File,
  nav: ShareNavigator = navigator,
  doc: Document = document,
): Promise<ShareOutcome> {
  const data: ShareData = { files: [file] };
  if (typeof nav.share === 'function' && nav.canShare?.(data) === true) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      throw error;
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
