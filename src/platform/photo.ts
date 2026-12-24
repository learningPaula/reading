/** The longest side of a stored photo: the biggest picture of a task is about 340 CSS px. */
const SIDE = 512;
const QUALITY = 0.85;

export interface Photo {
  bytes: ArrayBuffer;
  mimeType: string;
}

/**
 * The chosen photo made small and written anew as a JPEG, so without the place and the date that the
 * camera put into the file. Null when the browser cannot read it (HEIC outside Safari, no picture).
 */
export async function shrinkPhoto(file: Blob): Promise<Photo | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth, naturalHeight } = image;
    if (naturalWidth === 0 || naturalHeight === 0) return null;
    const scale = Math.min(1, SIDE / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (context === null) return null;
    context.fillStyle = '#fff'; // a JPEG has no transparency: the ground would be black
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', QUALITY);
    });
    if (small === null) return null;
    return { bytes: await small.arrayBuffer(), mimeType: small.type };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
