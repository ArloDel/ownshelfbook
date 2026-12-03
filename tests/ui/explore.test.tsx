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

test('the card is told its point; the stylesheet keeps it on the screen, whatever its size', async () => {
  const book = await useDataStore.getState().addBook({ title: 'A', type: 'buku' });
  useUiStore.setState({ exploring: true, exploreCard: { bookId: book.id, x: 400, y: 5000, pinned: false } });
  render(<ExploreCard />);
  const { style } = screen.getByRole('status', { name: 'Buku ditunjuk' });
  expect(style.getPropertyValue('--x')).toBe('400px');
  expect(style.getPropertyValue('--y')).toBe('5000px');
});
