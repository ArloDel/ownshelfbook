import { render, screen } from '@testing-library/react';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { ExploreCard } from '../../src/ui/room/ExploreCard';
import { resetAll } from './helpers';

beforeEach(resetAll);

test('the card names the book, its author and where it stands', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  const book = await useDataStore.getState().addBook({ title: 'Naruto', series: 'Naruto', volume: 12, type: 'komik', author: 'Masashi Kishimoto' });
  await useDataStore.getState().placeBooks([book.id], { shelfId: id, row: 0, col: 0 });
  useUiStore.setState({ exploring: true, exploreCard: { bookId: book.id, x: 100, y: 80, pinned: false } });
  render(<ExploreCard />);
  const card = screen.getByRole('status', { name: 'Buku ditunjuk' });
  expect(card).toHaveTextContent('Naruto 12');
  expect(card).toHaveTextContent('Masashi Kishimoto');
  expect(card).toHaveTextContent('Rak 1 T1K1');
});

test('no card when nothing is pointed at', () => {
  useUiStore.setState({ exploring: true, exploreCard: null });
  render(<ExploreCard />);
  expect(screen.queryByRole('status', { name: 'Buku ditunjuk' })).not.toBeInTheDocument();
});

test('the card has no picture: the book itself shows its cover', async () => {
  const book = await useDataStore.getState().addBook({ title: 'A', type: 'buku' });
  await useDataStore.getState().setFront(book.id, 'data:image/webp;base64,V1');
  useUiStore.setState({ exploring: true, exploreCard: { bookId: book.id, x: 100, y: 80, pinned: false } });
  render(<ExploreCard />);
  expect(screen.getByRole('status', { name: 'Buku ditunjuk' })).toHaveTextContent('A');
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

test('the card hangs under its point and stays on the screen', async () => {
  const book = await useDataStore.getState().addBook({ title: 'A', type: 'buku' });
  const at = (x: number, y: number) => {
    useUiStore.setState({ exploring: true, exploreCard: { bookId: book.id, x, y, pinned: false } });
    const { unmount } = render(<ExploreCard />);
    const { left, top } = screen.getByRole('status', { name: 'Buku ditunjuk' }).style;
    unmount();
    return [parseFloat(left), parseFloat(top)];
  };
  expect(at(400, 80)).toEqual([400, 92]);
  // Half of the widest card (16rem) fits on either side of `left`.
  expect(at(-50, 80)[0]).toBeGreaterThanOrEqual(128);
  expect(at(5000, 80)[0]).toBeLessThanOrEqual(window.innerWidth - 128);
  expect(at(400, 5000)[1]).toBeLessThanOrEqual(window.innerHeight - 90);
});
