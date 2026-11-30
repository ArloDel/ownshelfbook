/**
 * The bridge between the "Foto rak" button (outside the canvas) and the 3D view (inside it).
 * The view registers a taker that renders one frame and returns it as a PNG.
 */
type Taker = () => Promise<Blob | null>;

let current: Taker | null = null;

/** Register the taker; the returned function unregisters it, unless another took its place. */
export function setPhotoTaker(taker: Taker): () => void {
  current = taker;
  return () => {
    if (current === taker) current = null;
  };
}

/** A PNG of the 3D view, or null when there is no view to photograph. */
export async function takePhoto(): Promise<Blob | null> {
  return current ? current() : null;
}

export function photoFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `ownshelfbook-rak-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.png`;
}
