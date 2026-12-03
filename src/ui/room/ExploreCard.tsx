import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { bookLabel, placementLabel } from '../common/labels';

const GAP = 12;
/** Half the widest card (16rem), and room for its tallest text. */
const HALF_WIDTH = 136;
const HEIGHT = 110;

/**
 * The small card under the book being pointed at while exploring: under its foot, so neither its cover
 * nor the spines beside it are hidden. The book itself shows its front cover.
 */
export function ExploreCard() {
  const card = useUiStore((s) => s.exploreCard);
  const book = useDataStore((s) => (card ? s.books.find((b) => b.id === card.bookId) : undefined));
  const shelves = useDataStore((s) => s.shelves);
  if (!card || !book) return null;
  return (
    <div
      role="status"
      aria-label="Buku ditunjuk"
      className={card.pinned ? 'explore-card pinned' : 'explore-card'}
      style={{
        left: Math.max(HALF_WIDTH, Math.min(card.x, window.innerWidth - HALF_WIDTH)),
        top: Math.max(0, Math.min(card.y + GAP, window.innerHeight - HEIGHT)),
      }}
    >
      <strong>{bookLabel(book)}</strong>
      {book.author && <span>{book.author}</span>}
      <small>{placementLabel(book, shelves)}</small>
    </div>
  );
}
