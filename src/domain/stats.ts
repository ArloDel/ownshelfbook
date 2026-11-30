import { BOOK_DEFAULTS } from './books';
import { layerOf, slotUsage } from './placement';
import { canDoubleStack, columnCount } from './shelves';
import type { Book, Layer, Shelf } from './types';

/** Round to 0.1 cm, so float sums read cleanly. */
const r1 = (v: number) => Math.round(v * 10) / 10;
const average = (books: Book[]) => books.reduce((s, b) => s + b.thicknessCm, 0) / books.length;

export interface CollectionStats {
  total: number;
  komik: number;
  buku: number;
  /** Distinct series names (books without a series are not counted). */
  series: number;
  unplaced: number;
  /** Every book side by side, in cm. */
  thicknessCm: number;
}

export function collectionStats(books: Book[]): CollectionStats {
  return {
    total: books.length,
    komik: books.filter((b) => b.type === 'komik').length,
    buku: books.filter((b) => b.type === 'buku').length,
    series: new Set(books.flatMap((b) => (b.series ? [b.series] : []))).size,
    unplaced: books.filter((b) => b.placement === null).length,
    thicknessCm: r1(books.reduce((s, b) => s + b.thicknessCm, 0)),
  };
}

export interface ShelfStats {
  books: number;
  usedCm: number;
  /** Width of every slot, counted once per layer the shelf has. */
  capacityCm: number;
  /** Free width summed over slots; an overfull slot adds nothing. */
  freeCm: number;
  /** Books of average thickness that still fit, counted slot by slot. */
  fitsMore: number;
}

/**
 * Space on one shelf, front and (when deep enough) back layer. The estimate uses the average
 * thickness of the books on this shelf, else of the whole collection, else a default comic.
 */
export function shelfStats(books: Book[], shelf: Shelf): ShelfStats {
  const onShelf = books.filter((b) => b.placement?.shelfId === shelf.id);
  const sample = onShelf.length ? onShelf : books;
  const avg = sample.length ? average(sample) : BOOK_DEFAULTS.komik.thicknessCm;
  const layers: Layer[] = canDoubleStack(shelf) ? ['depan', 'belakang'] : ['depan'];
  let usedCm = 0;
  let capacityCm = 0;
  let freeCm = 0;
  let fitsMore = 0;
  for (let row = 0; row < shelf.rowHeightsCm.length; row++) {
    for (let col = 0; col < columnCount(shelf, row); col++) {
      for (const layer of layers) {
        const u = slotUsage(books, shelf, row, col, layer);
        const free = Math.max(0, u.capacityCm - u.usedCm);
        usedCm += u.usedCm;
        capacityCm += u.capacityCm;
        freeCm += free;
        // A hair of tolerance so 100 cm of 2 cm books is 50, not 49.
        fitsMore += Math.floor(free / avg + 1e-9);
      }
    }
  }
  const counted = onShelf.filter((b) => layers.includes(layerOf(b.placement!))).length;
  return { books: counted, usedCm: r1(usedCm), capacityCm: r1(capacityCm), freeCm: r1(freeCm), fitsMore };
}
