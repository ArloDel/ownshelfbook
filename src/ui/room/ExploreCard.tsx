import type { CSSProperties } from 'react';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { bookLabel, placementLabel } from '../common/labels';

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
      style={{ '--x': `${card.x}px`, '--y': `${card.y}px` } as CSSProperties}
    >
      <strong>{bookLabel(book)}</strong>
      {book.author && <span>{book.author}</span>}
      <small>{placementLabel(book, shelves)}</small>
    </div>
  );
}
