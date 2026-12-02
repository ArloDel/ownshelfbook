import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { CollectionPage } from '../../src/ui/collection/CollectionPage';
import { resetAll } from './helpers';

beforeEach(resetAll);

const data = () => useDataStore.getState();
const names = () => [...new Set(data().books.map((b) => b.series))];

async function setup() {
  await data().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  await data().addSeries({ series: 'Bleach', type: 'komik', from: 1, to: 2 });
  const user = userEvent.setup();
  render(<CollectionPage />);
  return user;
}

test('a series is renamed from its card, without opening it', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Edit nama Naruto' }));
  const field = within(screen.getByRole('dialog')).getByLabelText('Nama');
  expect(field).toHaveValue('Naruto');
  await user.clear(field);
  await user.type(field, 'Boruto{Enter}');
  expect(await screen.findByRole('button', { name: 'Boruto, 3 buku' })).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(names()).toEqual(['Boruto', 'Bleach']);
  expect(useUiStore.getState().openSeries).toBeNull();
});

test('a name that is taken is refused and the dialog stays; Batal changes nothing', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Edit nama Naruto' }));
  const dialog = screen.getByRole('dialog');
  await user.clear(within(dialog).getByLabelText('Nama'));
  await user.type(within(dialog).getByLabelText('Nama'), 'Bleach');
  await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('"Bleach" sudah ada di koleksi');
  await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(names()).toEqual(['Naruto', 'Bleach']);
});

test('a series is deleted from its card, only after confirming, and only that one', async () => {
  const user = await setup();
  await user.click(screen.getByRole('button', { name: 'Hapus Naruto' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Hapus "Naruto" beserta semua isinya (3 buku)?');
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batal' }));
  expect(data().books).toHaveLength(5);
  await user.click(screen.getByRole('button', { name: 'Hapus Naruto' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hapus' }));
  await waitFor(() => expect(names()).toEqual(['Bleach']));
  expect(data().books).toHaveLength(2);
  expect(useUiStore.getState().openSeries).toBeNull();
});
