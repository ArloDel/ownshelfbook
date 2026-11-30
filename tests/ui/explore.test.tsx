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

test('the card shows the front cover of that very book, and none when it has none', async () => {
  const [v1, v2] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
  await useDataStore.getState().setFront(v1.id, 'data:image/webp;base64,V1');
  useUiStore.setState({ exploring: true, exploreCard: { bookId: v1.id, x: 100, y: 80, pinned: false } });
  const { rerender } = render(<ExploreCard />);
  expect(screen.getByAltText('Sampul Naruto 1')).toHaveAttribute('src', 'data:image/webp;base64,V1');
  useUiStore.setState({ exploreCard: { bookId: v2.id, x: 100, y: 80, pinned: false } });
  rerender(<ExploreCard />);
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

test('low on the screen the card opens upwards, so a tall cover is not cut off', async () => {
  const book = await useDataStore.getState().addBook({ title: 'A', type: 'buku' });
  useUiStore.setState({ exploring: true, exploreCard: { bookId: book.id, x: 100, y: window.innerHeight - 20, pinned: false } });
  render(<ExploreCard />);
  const card = screen.getByRole('status', { name: 'Buku ditunjuk' });
  expect(card.style.top).toBe('');
  expect(card.style.bottom).toBe('32px');
});
