import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CollectionPage } from '../../src/ui/collection/CollectionPage';
import { useDataStore } from '../../src/store/dataStore';
import { resetAll } from './helpers';

beforeEach(resetAll);

async function openWishlist() {
  const user = userEvent.setup();
  render(<CollectionPage />);
  await user.click(screen.getByText('Daftar belanja'));
  return { user, list: screen.getByRole('group', { name: 'Daftar belanja' }) };
}

test('Salin copies every missing volume to the clipboard', async () => {
  const s = useDataStore.getState();
  const books = await s.addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 4 });
  await s.deleteBooks([books[2].id]);
  await s.setLastPublished('Naruto', 7);
  const { user, list } = await openWishlist();
  // After setup(): user-event puts its own clipboard on navigator.
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  expect(within(list).getByText(/Naruto: 3, 5–7/)).toBeInTheDocument();
  await user.click(within(list).getByRole('button', { name: 'Salin' }));
  expect(writeText).toHaveBeenCalledWith('Naruto: 3, 5–7');
  expect(within(list).getByRole('button', { name: 'Tersalin' })).toBeInTheDocument();
});

test('without gaps the wishlist says nothing is missing', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const { list } = await openWishlist();
  expect(within(list).getByText('Tidak ada volume yang hilang.')).toBeInTheDocument();
  expect(within(list).queryByRole('button', { name: 'Salin' })).not.toBeInTheDocument();
});

test('a refused clipboard says the copy failed', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 2, to: 3 });
  const { user, list } = await openWishlist();
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
  await user.click(within(list).getByRole('button', { name: 'Salin' }));
  expect(within(list).getByRole('button', { name: 'Gagal menyalin, coba lagi' })).toBeInTheDocument();
});
