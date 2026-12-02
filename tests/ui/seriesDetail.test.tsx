import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as repo from '../../src/persistence/repo';
import { useDataStore } from '../../src/store/dataStore';
import { SeriesDetail } from '../../src/ui/collection/SeriesDetail';
import { resetAll } from './helpers';

beforeEach(resetAll);

const onBack = vi.fn();
const data = () => useDataStore.getState();

async function setup(name = 'Naruto') {
  onBack.mockClear();
  await data().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 4 });
  await data().deleteBooks(data().books.filter((b) => b.volume === 3).map((b) => b.id));
  await data().addBook({ title: 'Laskar Pelangi', type: 'buku' });
  const user = userEvent.setup();
  render(<SeriesDetail name={name} onBack={onBack} />);
  return user;
}

const cards = () => within(screen.getByRole('list', { name: 'Volume Naruto' })).getAllByRole('listitem');

test('shows only the volumes of the series, with a numbered empty box where one is missing', async () => {
  await setup();
  expect(screen.getByRole('heading', { name: 'Naruto' })).toBeInTheDocument();
  expect(cards().map((c) => c.getAttribute('aria-label'))).toEqual(['Naruto 1', 'Naruto 2', 'Vol 3 belum ada', 'Naruto 4']);
});

test('a volume shows its front cover when it has one', async () => {
  await setup();
  const v2 = data().books.find((b) => b.volume === 2)!;
  await data().setFront(v2.id, 'data:image/webp;base64,V2');
  expect(await screen.findByRole('img', { name: 'Sampul Naruto 2' })).toHaveAttribute('src', 'data:image/webp;base64,V2');
  expect(screen.queryByRole('img', { name: 'Sampul Naruto 1' })).not.toBeInTheDocument();
});

test('volumes up to the last published get an empty box, at most 200 of them', async () => {
  await setup();
  await data().setLastPublished('Naruto', 6);
  await waitFor(() => expect(cards().at(-1)).toHaveAccessibleName('Vol 6 belum ada'));
  await data().setLastPublished('Naruto', 9999);
  await waitFor(() => expect(cards()).toHaveLength(3 + 200));
  expect(screen.getByText('Belum ada juga: vol 204–9999.')).toBeInTheDocument();
});

test('a single book opens as its own page with one card', async () => {
  await setup('Laskar Pelangi');
  expect(screen.getAllByRole('listitem')).toHaveLength(1);
  expect(screen.getByRole('listitem', { name: 'Laskar Pelangi' })).toHaveTextContent('Belum ditata');
});

test('the back button leaves the series', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Kembali' }));
  expect(onBack).toHaveBeenCalledOnce();
});

test('a volume can be edited from its card', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Edit Naruto 2' }));
  expect(within(screen.getByRole('form', { name: 'Edit buku' })).getByLabelText('Volume')).toHaveValue(2);
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument());
});

const volumes = () => data().books.filter((b) => b.series === 'Naruto').map((b) => b.volume);
const confirm = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'Hapus' });

test('one volume can be deleted from its card, after confirming', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Hapus Naruto 2' }));
  expect(volumes()).toEqual([1, 2, 4]);
  await user.click(confirm());
  await waitFor(() => expect(volumes()).toEqual([1, 4]));
});

test('picked volumes are deleted at once and leave the selection', async () => {
  const user = await setup();
  await user.click(screen.getByRole('checkbox', { name: 'Pilih Naruto 1' }));
  await user.click(screen.getByRole('checkbox', { name: 'Pilih Naruto 4' }));
  await user.click(screen.getByRole('button', { name: 'Hapus 2 buku' }));
  await user.click(confirm());
  await waitFor(() => expect(volumes()).toEqual([2]));
  expect(screen.queryByRole('region', { name: 'Buku dipilih' })).not.toBeInTheDocument();
});

test('select all takes only this series; deleting all of it leaves an empty page with a way back', async () => {
  const user = await setup();
  await user.click(screen.getByRole('checkbox', { name: 'Pilih semua Naruto' }));
  expect(screen.getByRole('region', { name: 'Buku dipilih' })).toHaveTextContent('3 dipilih');
  await user.click(screen.getByRole('button', { name: 'Hapus 3 buku' }));
  await user.click(confirm());
  expect(await screen.findByText('Tidak ada buku lagi di seri ini.')).toBeInTheDocument();
  expect(data().books.map((b) => b.title)).toEqual(['Laskar Pelangi']);
  expect(screen.getByRole('button', { name: 'Kembali' })).toBeInTheDocument();
});

test('clearing the selection keeps the books', async () => {
  const user = await setup();
  await user.click(screen.getByRole('checkbox', { name: 'Pilih semua Naruto' }));
  await user.click(screen.getByRole('button', { name: 'Batal pilih' }));
  expect(screen.getByRole('checkbox', { name: 'Pilih Naruto 1' })).not.toBeChecked();
  expect(volumes()).toEqual([1, 2, 4]);
});

test('deleting a book closes its open edit form', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Edit Naruto 2' }));
  await user.click(screen.getByRole('button', { name: 'Hapus Naruto 2' }));
  await user.click(confirm());
  await waitFor(() => expect(volumes()).toEqual([1, 4]));
  expect(screen.queryByRole('form')).not.toBeInTheDocument();
});

test('books stand in order: without a number first, then volume 0, 1 and up', async () => {
  await setup();
  await data().addBook({ title: 'Aaa', series: 'Naruto', volume: 0, type: 'komik' });
  await data().addBook({ title: 'Zzz', series: 'Naruto', type: 'komik' });
  await waitFor(() =>
    expect(cards().map((c) => c.getAttribute('aria-label'))).toEqual(['Zzz', 'Aaa 0', 'Naruto 1', 'Naruto 2', 'Vol 3 belum ada', 'Naruto 4']),
  );
});

test('cancelling a delete keeps the books and the selection', async () => {
  const user = await setup();
  await user.click(screen.getByRole('checkbox', { name: 'Pilih semua Naruto' }));
  await user.click(screen.getByRole('button', { name: 'Hapus 3 buku' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batal' }));
  expect(volumes()).toEqual([1, 2, 4]);
  expect(screen.getByRole('region', { name: 'Buku dipilih' })).toHaveTextContent('3 dipilih');
});

test('a delete that cannot be saved keeps the books and the selection', async () => {
  const user = await setup();
  vi.spyOn(repo, 'deleteBooks').mockRejectedValueOnce(new Error('closed'));
  await user.click(screen.getByRole('checkbox', { name: 'Pilih Naruto 1' }));
  await user.click(screen.getByRole('button', { name: 'Hapus 1 buku' }));
  await user.click(confirm());
  await waitFor(() => expect(data().error).not.toBeNull());
  expect(volumes()).toEqual([1, 2, 4]);
  expect(screen.getByRole('region', { name: 'Buku dipilih' })).toHaveTextContent('1 dipilih');
  data().clearError();
});
