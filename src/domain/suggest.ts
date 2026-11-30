import { seriesKey } from './covers';
import { booksInSlot } from './placement';
import { canDoubleStack, columnCount, riserOf, slotRect } from './shelves';
import type { Book, Layer, Shelf, SlotRef } from './types';

export interface SlotSuggestion extends SlotRef {
  layer: Layer;
  /** The slot already holds a book of the same series as one of the picked books. */
  sameSeries: boolean;
}

const FIT_EPS = 1e-6;
/** Back first: the back row fills before the front one hides it, as in the slot panel. */
const LAYERS: Layer[] = ['belakang', 'depan'];

/**
 * Slots where all picked books fit at once, by width and height. Order: a slot holding the same
 * series (tightest fit first), then empty slots, then the rest (tightest fit first); ties keep shelf order.
 * Picked books already standing somewhere do not count as filling that place.
 */
export function suggestSlots(books: Book[], shelves: Shelf[], ids: string[], max = 3): SlotSuggestion[] {
  const picked = new Set(ids);
  const moving = books.filter((b) => picked.has(b.id));
  if (!moving.length) return [];
  const width = moving.reduce((s, b) => s + b.thicknessCm, 0);
  const tallest = Math.max(...moving.map((b) => b.heightCm));
  const keys = new Set(moving.map(seriesKey));
  const staying = books.filter((b) => !picked.has(b.id));

  const found: (SlotSuggestion & { rank: number; spare: number; index: number })[] = [];
  for (const shelf of shelves) {
    const layers = canDoubleStack(shelf) ? LAYERS : (['depan'] as Layer[]);
    for (let row = 0; row < shelf.rowHeightsCm.length; row++) {
      for (let col = 0; col < columnCount(shelf, row); col++) {
        const rect = slotRect(shelf, row, col);
        for (const layer of layers) {
          const height = layer === 'belakang' ? rect.height - riserOf(shelf) : rect.height;
          const inside = booksInSlot(staying, { shelfId: shelf.id, row, col }, layer);
          const spare = rect.width - inside.reduce((s, b) => s + b.thicknessCm, 0) - width;
          if (spare < -FIT_EPS || tallest > height) continue;
          const sameSeries = inside.some((b) => keys.has(seriesKey(b)));
          const rank = sameSeries ? 0 : inside.length === 0 ? 1 : 2;
          found.push({ shelfId: shelf.id, row, col, layer, sameSeries, rank, spare, index: found.length });
        }
      }
    }
  }
  return found
    .sort((a, b) => a.rank - b.rank || (a.rank === 1 ? 0 : a.spare - b.spare) || a.index - b.index)
    .slice(0, max)
    .map(({ shelfId, row, col, layer, sameSeries }) => ({ shelfId, row, col, layer, sameSeries }));
}
