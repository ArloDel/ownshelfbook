import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CollectionPage } from '../../src/ui/collection/CollectionPage';
import { useDataStore } from '../../src/store/dataStore';
import { resetAll } from './helpers';

beforeEach(resetAll);

async function naruto(volumes: number[]) {
  const s = useDataStore.getState();
  for (const v of volumes) await s.addSeries({ series: 'Naruto', type: 'komik', from: v, to: v });
}

test('a series heading lists the volumes it is missing', async () => {
  await naruto([1, 2, 4, 7]);
  render(<CollectionPage />);
  const group = await screen.findByRole('region', { name: 'Naruto' });
  expect(within(group).getByText('Belum ada vol 3, 5–6')).toBeInTheDocument();
});

test('the last published volume adds the volumes not bought yet, and can be cleared', async () => {
  await naruto([1, 2]);
  const user = userEvent.setup();
  render(<CollectionPage />);
  const group = await screen.findByRole('region', { name: 'Naruto' });
  const field = within(group).getByLabelText('Volume terakhir terbit Naruto');
  await user.type(field, '5{Enter}');
  expect(useDataStore.getState().lastPublished).toEqual({ Naruto: 5 });
  expect(within(group).getByText('Belum ada vol 3–5')).toBeInTheDocument();
  await user.clear(field);
  await user.tab();
  expect(useDataStore.getState().lastPublished).toEqual({});
  expect(within(group).queryByText(/Belum ada/)).not.toBeInTheDocument();
});

test('a complete series up to its last published volume says so', async () => {
  await naruto([1, 2]);
  await useDataStore.getState().setLastPublished('Naruto', 2);
  render(<CollectionPage />);
  const group = await screen.findByRole('region', { name: 'Naruto' });
  expect(within(group).getByText('Lengkap')).toBeInTheDocument();
});

test('missing volumes count the whole series, not only the books a filter shows', async () => {
  await naruto([1, 2, 3]);
  const id = await useDataStore.getState().addShelf('kubus');
  const first = useDataStore.getState().books.find((b) => b.volume === 1)!;
  await useDataStore.getState().placeBooks([first.id], { shelfId: id, row: 0, col: 0 });
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.selectOptions(screen.getByLabelText('Status'), 'belum');
  const group = await screen.findByRole('region', { name: 'Naruto' });
  expect(within(group).queryByText(/Belum ada/)).not.toBeInTheDocument();
});

test('a book without volumes has no missing volumes and no last published field', async () => {
  await useDataStore.getState().addBook({ title: 'Laskar Pelangi', type: 'buku' });
  render(<CollectionPage />);
  const group = await screen.findByRole('region', { name: 'Laskar Pelangi' });
  expect(within(group).queryByLabelText(/Volume terakhir terbit/)).not.toBeInTheDocument();
});

test('a last published volume out of range is not saved', async () => {
  await naruto([1]);
  const user = userEvent.setup();
  render(<CollectionPage />);
  const field = await screen.findByLabelText('Volume terakhir terbit Naruto');
  await user.type(field, '0{Enter}');
  expect(useDataStore.getState().lastPublished).toEqual({});
  expect(field).toHaveValue(null);
});
