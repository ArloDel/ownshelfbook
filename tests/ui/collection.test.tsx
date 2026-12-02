import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookForm } from '../../src/ui/collection/BookForm';
import { CollectionPage } from '../../src/ui/collection/CollectionPage';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { resetAll } from './helpers';

beforeEach(resetAll);

async function addSeries(from: string, to: string) {
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByRole('button', { name: 'Tambah berseri' }));
  const form = screen.getByRole('form', { name: 'Tambah berseri' });
  await user.type(within(form).getByLabelText('Nama seri'), 'Naruto');
  await user.selectOptions(within(form).getByLabelText('Jenis'), 'komik');
  await user.clear(within(form).getByLabelText('Dari volume'));
  await user.type(within(form).getByLabelText('Dari volume'), from);
  await user.clear(within(form).getByLabelText('Sampai volume'));
  await user.type(within(form).getByLabelText('Sampai volume'), to);
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  return user;
}

test('bulk add series shows the volumes grouped', async () => {
  await addSeries('1', '5');
  const group = await screen.findByRole('region', { name: 'Naruto' });
  expect(within(group).getAllByRole('listitem')).toHaveLength(5);
  expect(useDataStore.getState().books).toHaveLength(5);
});

test('bad range shows an error and adds nothing', async () => {
  await addSeries('5', '1');
  expect(await screen.findByRole('alert')).toHaveTextContent(/tidak boleh lebih besar/);
  expect(useDataStore.getState().books).toHaveLength(0);
});

test('add a single book', async () => {
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByRole('button', { name: 'Tambah buku' }));
  const form = screen.getByRole('form', { name: 'Tambah buku' });
  await user.type(within(form).getByLabelText('Judul'), 'Laskar Pelangi');
  await user.selectOptions(within(form).getByLabelText('Jenis'), 'buku');
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  expect(await screen.findByRole('region', { name: 'Laskar Pelangi' })).toBeInTheDocument();
});

test('delete asks for confirmation', async () => {
  const user = await addSeries('1', '2');
  const group = await screen.findByRole('region', { name: 'Naruto' });
  const [first] = within(group).getAllByRole('listitem');
  await user.click(within(first).getByRole('button', { name: /Hapus/ }));
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('Hapus 1 buku?');
  await user.click(within(dialog).getByRole('button', { name: 'Hapus' }));
  expect(within(screen.getByRole('region', { name: 'Naruto' })).getAllByRole('listitem')).toHaveLength(1);
});

test('filter by status', async () => {
  const user = await addSeries('1', '2');
  await user.selectOptions(screen.getByLabelText('Status'), 'ditata');
  expect(screen.queryByRole('region', { name: 'Naruto' })).not.toBeInTheDocument();
});

test('a book on the back layer says so in its placement', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  const [b] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 1 });
  await useDataStore.getState().placeBooks([b.id], { shelfId: id, row: 0, col: 0 }, 'belakang');
  render(<CollectionPage />);
  expect(await screen.findByText('Rak 1 T1K1 belakang')).toBeInTheDocument();
});

async function twoSeries() {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  await useDataStore.getState().addSeries({ series: 'One Piece', type: 'komik', from: 1, to: 2 });
}

test('cari seri shows only the matching series', async () => {
  await twoSeries();
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.type(screen.getByRole('searchbox', { name: 'Cari seri' }), 'piece');
  expect(screen.getByRole('region', { name: 'One Piece' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Naruto' })).toBeNull();
});

test('cari seri starts from the query in the ui store', async () => {
  await twoSeries();
  useUiStore.setState({ collectionQuery: 'naruto' });
  render(<CollectionPage />);
  expect(screen.getByRole('searchbox', { name: 'Cari seri' })).toHaveValue('naruto');
  expect(screen.getByRole('region', { name: 'Naruto' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'One Piece' })).toBeNull();
});

test('cari seri says so when nothing matches', async () => {
  await twoSeries();
  useUiStore.setState({ collectionQuery: 'zzz' });
  render(<CollectionPage />);
  expect(screen.getByText('Tidak ada seri yang cocok.')).toBeInTheDocument();
});

test('a blank cari seri shows every series', async () => {
  await twoSeries();
  useUiStore.setState({ collectionQuery: '   ' });
  render(<CollectionPage />);
  expect(screen.getByRole('region', { name: 'Naruto' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'One Piece' })).toBeInTheDocument();
  expect(screen.queryByText('Tidak ada seri yang cocok.')).toBeNull();
});

test('selecting while filtered counts only the shown series', async () => {
  await twoSeries();
  useUiStore.setState({ collectionQuery: 'piece' });
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByRole('checkbox', { name: 'Pilih semua One Piece' }));
  const bar = screen.getByRole('region', { name: 'Buku dipilih' });
  expect(bar).toHaveTextContent('2 dipilih');
  expect(within(bar).getByRole('button', { name: 'Hapus 2 buku' })).toBeInTheDocument();
});

test('a series chosen exactly shows only that series, not ones holding its name', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  await useDataStore.getState().addSeries({ series: 'Boruto: Naruto Next Generations', type: 'komik', from: 1, to: 2 });
  useUiStore.getState().setCollectionQuery('Naruto', true);
  render(<CollectionPage />);
  expect(screen.getByRole('region', { name: 'Naruto' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Boruto: Naruto Next Generations' })).toBeNull();
});

test('typing in cari seri goes back to a loose match', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  useUiStore.getState().setCollectionQuery('Naruto', true);
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.type(screen.getByRole('searchbox', { name: 'Cari seri' }), 'x');
  expect(useUiStore.getState().collectionExact).toBe(false);
});

test('choosing a series resets jenis and status so it shows', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const user = userEvent.setup();
  render(<CollectionPage />);
  const status = screen.getByLabelText('Status');
  await user.selectOptions(status, 'ditata');
  expect(screen.queryByRole('region', { name: 'Naruto' })).toBeNull();
  act(() => useUiStore.getState().setCollectionQuery('Naruto', true));
  expect(screen.getByRole('region', { name: 'Naruto' })).toBeInTheDocument();
  expect(status).toHaveValue('semua');
});

test('a volume past 9999 is refused, for a new book and for an edit', async () => {
  const book = await useDataStore.getState().addBook({ title: 'Naruto', series: 'Naruto', volume: 1, type: 'komik' });
  const user = userEvent.setup();
  const { unmount } = render(<BookForm book={book} onDone={() => {}} />);
  await user.clear(screen.getByLabelText('Volume'));
  await user.type(screen.getByLabelText('Volume'), '10000');
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  expect(await screen.findByText('Nomor volume maksimal 9999')).toBeInTheDocument();
  unmount();
  render(<BookForm onDone={() => {}} />);
  await user.type(screen.getByLabelText('Judul'), 'Bleach');
  await user.type(screen.getByLabelText('Volume'), '10000');
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  expect(await screen.findByText('Nomor volume maksimal 9999')).toBeInTheDocument();
  expect(useDataStore.getState().books.map((b) => b.volume)).toEqual([1]);
});

test('deleting a book closes its open edit form', async () => {
  await useDataStore.getState().addBook({ title: 'Bleach', type: 'komik' });
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByRole('button', { name: 'Edit Bleach' }));
  await user.click(screen.getByRole('button', { name: 'Hapus Bleach' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hapus' }));
  await vi.waitFor(() => expect(useDataStore.getState().books).toEqual([]));
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
});
