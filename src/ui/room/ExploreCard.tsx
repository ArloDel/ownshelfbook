import type { CSSProperties } from 'react';
import { useDataStore } from '../../store/dataStore';
import { useUiStore } from '../../store/uiStore';
import { bookLabel, placementLabel } from '../common/labels';

const GAP = 12;

/**
 * Where the card sits next to the pointer. In the lower half of the screen it opens upwards,
 * so a card with a tall cover is not cut off at the bottom.
 */
function cardPosition(x: number, y: number): CSSProperties {
  return y > window.innerHeight / 2 ? { left: x + GAP, bottom: window.innerHeight - y + GAP } : { left: x + GAP, top: y + GAP };
}

/**
 * The small card next to the pointer for the book being pointed at while exploring.
 * It shows the book's own front cover: on the shelf only the last book of a row shows its side.
 */
export function ExploreCard() {
  const card = useUiStore((s) => s.exploreCard);
  const book = useDataStore((s) => (card ? s.books.find((b) => b.id === card.bookId) : undefined));
  const front = useDataStore((s) => (card ? s.fronts[card.bookId] : undefined));
  const shelves = useDataStore((s) => s.shelves);
  if (!card || !book) return null;
  return (
    <div
      role="status"
      aria-label="Buku ditunjuk"
      className={card.pinned ? 'explore-card pinned' : 'explore-card'}
      style={cardPosition(card.x, card.y)}
    >
      {front && <img src={front} alt={`Sampul ${bookLabel(book)}`} className="explore-cover" />}
      <strong>{bookLabel(book)}</strong>
      {book.author && <span>{book.author}</span>}
      <small>{placementLabel(book, shelves)}</small>
    </div>
  );
}
