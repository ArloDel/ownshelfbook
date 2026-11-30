import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CollectionPage } from '../../src/ui/collection/CollectionPage';
import { useDataStore } from '../../src/store/dataStore';
import { resetAll } from './helpers';

beforeEach(resetAll);

async function setup() {
  const s = useDataStore.getState();
  const id = await s.addShelf('dinding');
  const books = await s.addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 4, thicknessCm: 2 });
  await s.addBook({ title: 'Laskar Pelangi', type: 'buku', thicknessCm: 3 });
  await s.placeBooks(books.slice(0, 3).map((b) => b.id), { shelfId: id, row: 0, col: 0 });
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByText('Statistik'));
  return screen.getByRole('group', { name: 'Statistik' });
}

test('statistics show collection totals', async () => {
  const stats = await setup();
  expect(within(stats).getByText('Total buku').nextSibling).toHaveTextContent('5');
  expect(within(stats).getByText('Komik / buku').nextSibling).toHaveTextContent('4 / 1');
  expect(within(stats).getByText('Seri').nextSibling).toHaveTextContent('1');
  expect(within(stats).getByText('Belum ditata').nextSibling).toHaveTextContent('2');
  expect(within(stats).getByText('Panjang semua punggung').nextSibling).toHaveTextContent('11 cm');
});

test('statistics show each shelf: books, used and free width, and how many more fit', async () => {
  const stats = await setup();
  const row = within(stats).getByRole('row', { name: /Rak 1/ });
  const cells = within(row).getAllByRole('cell').map((c) => c.textContent);
  // Rak dinding: two 100 cm slots; 3 × 2 cm used; average 2 cm → 47 + 50 more.
  expect(cells).toEqual(['Rak 1', '3', '6 cm', '1,9 m', '±97']);
});

test('without shelves the statistics say there are none', async () => {
  await useDataStore.getState().addBook({ title: 'Laskar Pelangi', type: 'buku' });
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByText('Statistik'));
  expect(within(screen.getByRole('group', { name: 'Statistik' })).getByText('Belum ada rak.')).toBeInTheDocument();
});

test('an empty collection has no statistics', () => {
  render(<CollectionPage />);
  expect(screen.queryByText('Statistik')).not.toBeInTheDocument();
});
