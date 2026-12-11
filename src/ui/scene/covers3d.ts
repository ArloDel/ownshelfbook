import { seriesKey } from '../../domain/covers';
import type { Book } from '../../domain/types';
import { bookLabel } from '../common/labels';
import type { PlacedBook } from './BooksMesh';
import type { Band } from './bookLook';

/**
 * Split placed books into plain ones and, per series key, the ones whose series has a spine image.
 * A highlighted book is drawn plain, so its yellow highlight is not hidden behind the picture.
 */
export function splitByCover(placed: PlacedBook[], covers: Record<string, string>, highlightId?: string | null) {
  const plain: PlacedBook[] = [];
  const covered = new Map<string, PlacedBook[]>();
  for (const p of placed) {
    const key = seriesKey(p.book);
    if (!covers[key] || p.book.id === highlightId) {
      plain.push(p);
      continue;
    }
    const list = covered.get(key);
    if (list) list.push(p);
    else covered.set(key, [p]);
  }
  return { plain, covered };
}

/** The pictures on a book: the spine image belongs to the series, the front cover to the book itself. */
export function picturesOf(book: Book, covers: Record<string, string>, fronts: Record<string, string>): { spine?: string; front?: string } {
  return { spine: covers[seriesKey(book)], front: fronts[book.id] };
}

/** On a spine with an image, the volume number is what tells volumes apart. */
export function spineLabelText(book: Book, hasCover: boolean): string {
  return hasCover && book.volume !== undefined ? String(book.volume) : bookLabel(book);
}

/** Font size for a volume number on a spine `width` cm wide: more digits, smaller type, never above 2.2 cm. */
export function volumeFontSize(width: number, text: string): number {
  return Math.min(2.2, (width * 0.8) / Math.max(1, text.length * 0.6));
}

/**
 * Split the books whose side is in view: by book id the ones with their own front cover
 * (`fronts` is keyed by book id), and the rest, which get a plain cover.
 * A book pulled out of the shelf (in `away`) leaves the side of the book before it in view.
 * A highlighted book is plain so its highlight shows.
 */
export function splitSides(placed: PlacedBook[], fronts: Record<string, string>, highlightId?: string | null, away?: ReadonlySet<string>) {
  const plain: PlacedBook[] = [];
  const covered = new Map<string, PlacedBook>();
  for (const [i, p] of placed.entries()) {
    // placedLayout lists each layer left to right, so the next entry is the neighbour when it shares slot and layer.
    const next = placed[i + 1];
    const gapAfter = !!away?.has(next?.book.id) && sameLayer(p, next);
    if (!p.sideOpen && !gapAfter) continue;
    if (fronts[p.book.id] && p.book.id !== highlightId) covered.set(p.book.id, p);
    else plain.push(p);
  }
  return { plain, covered };
}

const FRAME_WIDTH = 0.5;
const FRAME_INSET = 0.6;
const FRAME_LIFT = 0.03;

/** A thin frame on the right side of a book (book-local cm), so a cover without a picture still reads as one. */
export function sideFrame([w, h, d]: [number, number, number]): Band[] {
  const x = w / 2 + FRAME_LIFT;
  const y = h / 2 - FRAME_INSET - FRAME_WIDTH / 2;
  const z = d / 2 - FRAME_INSET - FRAME_WIDTH / 2;
  const acrossDepth: [number, number, number] = [0.04, FRAME_WIDTH, d];
  const alongHeight: [number, number, number] = [0.04, h, FRAME_WIDTH];
  return [
    { position: [x, y, 0], size: acrossDepth },
    { position: [x, -y, 0], size: acrossDepth },
    { position: [x, 0, z], size: alongHeight },
    { position: [x, 0, -z], size: alongHeight },
  ];
}

/** Text on a plain cover: the series (or title) big, the volume under it. */
export function sideLabel(book: Book): { title: string; volume?: string } {
  return { title: book.series ?? book.title, ...(book.volume !== undefined ? { volume: `Vol. ${book.volume}` } : {}) };
}

function sameLayer(a: PlacedBook, b: PlacedBook) {
  const [x, y] = [a.book.placement, b.book.placement];
  return a.layer === b.layer && !!x && !!y && x.shelfId === y.shelfId && x.row === y.row && x.col === y.col;
}
