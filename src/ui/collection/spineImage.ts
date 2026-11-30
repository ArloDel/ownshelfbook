import { frontSize, spineCrop } from '../../domain/covers';

export const NOT_AN_IMAGE = 'File ini bukan gambar yang bisa dibaca.';

/** Decode a picked, pasted or dropped file into an image element. */
export function loadImage(source: Blob): Promise<HTMLImageElement> {
  if (!source.type.startsWith('image/')) return Promise.reject(new Error(NOT_AN_IMAGE));
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(source);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
      else reject(new Error(NOT_AN_IMAGE));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(NOT_AN_IMAGE));
    };
    img.src = url;
  });
}

/**
 * Cut the spine strip out of an image and shrink it to 512 px tall.
 * WebP when the browser can encode it, otherwise JPEG.
 */
export function renderSpine(img: HTMLImageElement, ratio: number, pos: number): string {
  const c = spineCrop(img.naturalWidth, img.naturalHeight, ratio, pos);
  return draw(img, c.sx, c.sy, c.sw, c.sh, c.outW, c.outH);
}

/** The whole picture as the series front cover, shrunk to fit 512 × 512. */
export function renderFront(img: HTMLImageElement): string {
  const { outW, outH } = frontSize(img.naturalWidth, img.naturalHeight);
  return draw(img, 0, 0, img.naturalWidth, img.naturalHeight, outW, outH);
}

function draw(img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number, outW: number, outH: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(NOT_AN_IMAGE);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
  const webp = canvas.toDataURL('image/webp', 0.8);
  // Browsers that cannot encode WebP get JPEG, which stays small; PNG of a photo can be too big for a backup.
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}

/** Download a found cover and make both pictures from it: the spine strip (crop centred) and the front cover. */
export async function coverFromUrl(url: string, ratio: number): Promise<{ spine: string; front: string }> {
  // Saving the book waits on this: never longer than a slow cover server deserves.
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(NOT_AN_IMAGE);
  const img = await loadImage(await res.blob());
  return { spine: renderSpine(img, ratio, 0.5), front: renderFront(img) };
}
