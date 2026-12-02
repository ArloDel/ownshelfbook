import { act, render, screen, waitFor, within } from '@testing-library/react';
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

test('a new series opens on its own page with its volumes', async () => {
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
  // Volume 1 is gone: its place is an empty box now.
  expect(await screen.findByRole('listitem', { name: 'Vol 1 belum ada' })).toBeInTheDocument();
  expect(useDataStore.getState().books).toHaveLength(1);
});

test('a book on the back layer says so in its placement', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  const [b] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 1 });
  await useDataStore.getState().placeBooks([b.id], { shelfId: id, row: 0, col: 0 }, 'belakang');
  useUiStore.setState({ openSeries: 'Naruto' });
  render(<CollectionPage />);
  expect(await screen.findByText('Rak 1 T1K1 belakang')).toBeInTheDocument();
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
  useUiStore.setState({ openSeries: 'Bleach' });
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByRole('button', { name: 'Edit Bleach' }));
  await user.click(screen.getByRole('button', { name: 'Hapus Bleach' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hapus' }));
  await vi.waitFor(() => expect(useDataStore.getState().books).toEqual([]));
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
});

async function catalog() {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  await useDataStore.getState().addSeries({ series: 'One Piece', type: 'komik', from: 1, to: 2 });
  await useDataStore.getState().addBook({ title: 'Laskar Pelangi', type: 'buku' });
  const user = userEvent.setup();
  render(<CollectionPage />);
  return user;
}

const card = (name: string) => screen.queryByRole('button', { name: new RegExp(`^${name}, `) });
const heading = (name: string) => screen.getByRole('heading', { name });

test('a card opens its series; Kembali goes back to the card, with focus on it', async () => {
  const user = await catalog();
  expect(card('Laskar Pelangi')).toBeNull();
  await user.click(card('Naruto')!);
  expect(heading('Naruto')).toHaveFocus();
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  expect(card('One Piece')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(card('Naruto')).toHaveFocus();
});

test('opening a series starts at the top; Kembali restores the scroll position', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const user = userEvent.setup();
  const { container } = render(
    <main className="page">
      <CollectionPage />
    </main>,
  );
  const page = container.querySelector('.page')!;
  page.scrollTop = 500;
  await user.click(card('Naruto')!);
  expect(page.scrollTop).toBe(0);
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(page.scrollTop).toBe(500);
});

test('the open series says where it sits, and Kembali lands on the tab of its type', async () => {
  const user = await catalog();
  act(() => useUiStore.getState().openSeriesView('Laskar Pelangi'));
  expect(screen.getByText('Koleksi › Buku')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(screen.getByRole('tab', { name: 'Buku 1' })).toHaveAttribute('aria-selected', 'true');
  expect(card('Laskar Pelangi')).toHaveFocus();
});

test('cari seri filters the cards and starts from the query in the ui store', async () => {
  useUiStore.setState({ collectionQuery: 'naruto' });
  const user = await catalog();
  const box = screen.getByRole('searchbox', { name: 'Cari seri' });
  expect(box).toHaveValue('naruto');
  expect(card('One Piece')).toBeNull();
  await user.clear(box);
  await user.type(box, 'piece');
  expect(card('One Piece')).toBeInTheDocument();
  expect(card('Naruto')).toBeNull();
});

test('the status filter keeps whole cards: the count still covers the whole series', async () => {
  const user = await catalog();
  const id = await useDataStore.getState().addShelf('kubus');
  const v2 = useDataStore.getState().books.find((b) => b.series === 'Naruto' && b.volume === 2)!;
  await act(() => useDataStore.getState().placeBooks([v2.id], { shelfId: id, row: 0, col: 0 }));
  await user.selectOptions(screen.getByLabelText('Status'), 'ditata');
  // Built from all three volumes: not "1 buku, belum lengkap".
  expect(screen.getByRole('button', { name: 'Naruto, 3 buku' })).toBeInTheDocument();
  expect(card('One Piece')).toBeNull();
  // Naruto has both placed and unplaced volumes, so it shows under either status.
  await user.selectOptions(screen.getByLabelText('Status'), 'belum');
  expect(card('Naruto')).toBeInTheDocument();
  expect(card('One Piece')).toBeInTheDocument();
});

test('renaming the last book of an open series follows it to its new name', async () => {
  const user = await catalog();
  act(() => useUiStore.getState().openSeriesView('Laskar Pelangi'));
  await user.click(screen.getByRole('button', { name: 'Edit Laskar Pelangi' }));
  await user.type(screen.getByLabelText('Judul'), ' 2');
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(heading('Laskar Pelangi 2')).toHaveFocus());
  expect(screen.queryByRole('form')).toBeNull();
});

test('moving one of several volumes to another series stays on the page', async () => {
  const user = await catalog();
  act(() => useUiStore.getState().openSeriesView('Naruto'));
  await user.click(screen.getByRole('button', { name: 'Edit Naruto 3' }));
  await user.clear(screen.getByLabelText('Seri (opsional)'));
  await user.type(screen.getByLabelText('Seri (opsional)'), 'One Piece');
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
  expect(heading('Naruto')).toBeInTheDocument();
});

test('opening another series does not carry over an open form', async () => {
  const user = await catalog();
  act(() => useUiStore.getState().openSeriesView('Naruto'));
  await user.click(screen.getByRole('button', { name: 'Edit Naruto 1' }));
  act(() => useUiStore.getState().openSeriesView('One Piece'));
  expect(heading('One Piece')).toBeInTheDocument();
  expect(screen.queryByRole('form')).toBeNull();
});

test('cancelling a new book opens nothing', async () => {
  const user = await catalog();
  await user.click(screen.getByRole('button', { name: 'Tambah buku' }));
  await user.click(screen.getByRole('button', { name: 'Batal' }));
  expect(useUiStore.getState().openSeries).toBeNull();
  expect(screen.queryByRole('form')).toBeNull();
});

test('an empty collection shows one message and no tabs', () => {
  render(<CollectionPage />);
  expect(screen.getByText(/Koleksimu masih kosong/)).toBeInTheDocument();
  expect(screen.queryByRole('tab')).toBeNull();
});

test('opened statistics stay open after visiting a series', async () => {
  const user = await catalog();
  await user.click(screen.getByText('Statistik'));
  await user.click(card('Naruto')!);
  expect(screen.getByText('Statistik')).not.toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(screen.getByRole('group', { name: 'Statistik' })).toHaveAttribute('open');
});

test('on phones the document scrolls: it starts at the top and is restored too', async () => {
  const user = await catalog();
  const doc = document.documentElement;
  doc.scrollTop = 300;
  await user.click(card('Naruto')!);
  expect(doc.scrollTop).toBe(0);
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(doc.scrollTop).toBe(300);
  doc.scrollTop = 0;
});

test('when the filter hides the card, Kembali puts the focus on the tab', async () => {
  useUiStore.setState({ collectionQuery: 'piece', openSeries: 'Naruto' });
  const user = await catalog();
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(card('Naruto')).toBeNull();
  expect(screen.getByRole('tab', { name: 'Komik 1' })).toHaveFocus();
});

test('a new book with a series opens the series, not its title', async () => {
  const user = await catalog();
  await user.click(screen.getByRole('button', { name: 'Tambah buku' }));
  await user.type(screen.getByLabelText('Judul'), 'Buku Seni');
  await user.type(screen.getByLabelText('Seri (opsional)'), 'Naruto');
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(heading('Naruto')).toBeInTheDocument());
  expect(screen.getByRole('listitem', { name: 'Buku Seni' })).toBeInTheDocument();
});

test('cancelling a new series opens nothing', async () => {
  const user = await catalog();
  await user.click(screen.getByRole('button', { name: 'Tambah berseri' }));
  await user.click(screen.getByRole('button', { name: 'Batal' }));
  expect(useUiStore.getState().openSeries).toBeNull();
});
