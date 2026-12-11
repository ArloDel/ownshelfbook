import { useMemo } from 'react';
import { SpotLight } from 'three';
import { shelfSize } from '../../domain/shelves';
import type { Book, Shelf } from '../../domain/types';
import { useUiStore } from '../../store/uiStore';
import { bookView } from './CameraFocus';

type Place = Pick<Shelf, 'position' | 'elevationCm' | 'rotationY'>;

/** A spotlight above and in front of the shelf, aimed at its middle. Metres, world space. */
export function spotFor(shelf: Place, { height, depth }: { height: number; depth: number }) {
  // bookView turns a shelf-local cm point into world metres.
  return {
    position: bookView(shelf, [0, height + 50, depth / 2 + 70]).target,
    target: bookView(shelf, [0, height / 2, 0]).target,
  };
}

/** Shelves holding at least one book: an empty shelf has nothing to light. */
export function litShelves<S extends Pick<Shelf, 'id'>>(shelves: S[], books: { placement: { shelfId: string } | null }[]): S[] {
  const filled = new Set(books.map((b) => b.placement?.shelfId));
  return shelves.filter((s) => filled.has(s.id));
}

/** Sorot rak: a warm spotlight over every shelf with books. ponytail: one light per shelf, fine for a room's worth; pool them if rooms get crowded. */
export function ShelfSpots({ shelves, books }: { shelves: Shelf[]; books: Book[] }) {
  const spot = useUiStore((s) => s.spot);
  return spot ? litShelves(shelves, books).map((s) => <Spot key={s.id} shelf={s} />) : null;
}

function Spot({ shelf }: { shelf: Shelf }) {
  const light = useMemo(() => new SpotLight('#ffd6a0', 12, 5, 0.6, 0.75, 2), []);
  const { position, target } = spotFor(shelf, shelfSize(shelf));
  return (
    <>
      <primitive object={light} position={position} />
      {/* In the scene, so the light follows it when the shelf moves. */}
      <primitive object={light.target} position={target} />
    </>
  );
}
