import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lookupIsbn } from '../../src/lookup/isbnLookup';
import { useDataStore } from '../../src/store/dataStore';
import { BookForm } from '../../src/ui/collection/BookForm';
import { coverFromUrl } from '../../src/ui/collection/spineImage';
import { resetAll } from './helpers';

vi.mock('../../src/lookup/isbnLookup', () => ({
  LOOKUP_OFFLINE: 'Tidak bisa menghubungi layanan pencarian.',
  lookupIsbn: vi.fn(),
}));

vi.mock('../../src/ui/collection/spineImage', () => ({ coverFromUrl: vi.fn() }));

beforeEach(async () => {
  await resetAll();
  vi.mocked(lookupIsbn).mockReset();
  vi.mocked(coverFromUrl).mockReset();
});

function open(onDone = vi.fn()) {
  const user = userEvent.setup();
  render(<BookForm onDone={onDone} />);
  const form = screen.getByRole('form', { name: 'Tambah buku' });
  return { user, form, onDone };
}

test('Cari fills the empty fields from the ISBN and the book is saved with it', async () => {
  vi.mocked(lookupIsbn).mockResolvedValue({ title: 'Claymore', series: 'Claymore', volume: 3, author: 'Norihiro Yagi', source: 'Open Library' });
  const { user, form, onDone } = open();
  await user.type(within(form).getByLabelText('ISBN'), '1-4215-0620-3');
  await user.click(within(form).getByRole('button', { name: 'Cari' }));
  expect(lookupIsbn).toHaveBeenCalledWith('9781421506203');
  await waitFor(() => expect(within(form).getByLabelText('Judul')).toHaveValue('Claymore'));
  expect(within(form).getByLabelText('Seri (opsional)')).toHaveValue('Claymore');
  expect(within(form).getByLabelText('Volume')).toHaveValue(3);
  expect(within(form).getByLabelText('Penulis (opsional)')).toHaveValue('Norihiro Yagi');
  expect(within(form).getByRole('status')).toHaveTextContent('Ditemukan di Open Library');
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(useDataStore.getState().books[0]).toMatchObject({ title: 'Claymore', volume: 3, isbn: '9781421506203' });
});

test('what was already typed is kept', async () => {
  vi.mocked(lookupIsbn).mockResolvedValue({ title: 'Claymore', series: 'Claymore', volume: 3, author: 'Norihiro Yagi', source: 'Open Library' });
  const { user, form } = open();
  await user.type(within(form).getByLabelText('Judul'), 'Judul saya');
  await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
  await user.click(within(form).getByRole('button', { name: 'Cari' }));
  await waitFor(() => expect(within(form).getByLabelText('Penulis (opsional)')).toHaveValue('Norihiro Yagi'));
  expect(within(form).getByLabelText('Judul')).toHaveValue('Judul saya');
});

test('an invalid ISBN is caught before asking anyone', async () => {
  const { user, form } = open();
  await user.type(within(form).getByLabelText('ISBN'), '12345');
  await user.click(within(form).getByRole('button', { name: 'Cari' }));
  expect(lookupIsbn).not.toHaveBeenCalled();
  expect(within(form).getByRole('alert')).toHaveTextContent('ISBN tidak valid');
});

test('not found says so and leaves the form as it was', async () => {
  vi.mocked(lookupIsbn).mockResolvedValue(null);
  const { user, form } = open();
  await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
  await user.click(within(form).getByRole('button', { name: 'Cari' }));
  expect(await within(form).findByRole('status')).toHaveTextContent('Tidak ditemukan');
  expect(within(form).getByLabelText('Judul')).toHaveValue('');
});

test('no connection shows the error', async () => {
  vi.mocked(lookupIsbn).mockRejectedValue(new Error('Tidak bisa menghubungi layanan pencarian.'));
  const { user, form } = open();
  await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
  await user.click(within(form).getByRole('button', { name: 'Cari' }));
  expect(await within(form).findByRole('alert')).toHaveTextContent('Tidak bisa menghubungi');
});

test('Enter in the ISBN field searches instead of saving the form', async () => {
  vi.mocked(lookupIsbn).mockResolvedValue({ title: 'Laskar Pelangi', source: 'Open Library' });
  const { user, form, onDone } = open();
  await user.type(within(form).getByLabelText('ISBN'), '9781421506203{Enter}');
  await waitFor(() => expect(within(form).getByLabelText('Judul')).toHaveValue('Laskar Pelangi'));
  expect(onDone).not.toHaveBeenCalled();
});

test('editing a book shows and saves its ISBN', async () => {
  const b = await useDataStore.getState().addBook({ title: 'A', type: 'buku', isbn: '9781421506203' });
  const user = userEvent.setup();
  render(<BookForm book={b} onDone={vi.fn()} />);
  const form = screen.getByRole('form', { name: 'Edit buku' });
  expect(within(form).getByLabelText('ISBN')).toHaveValue('9781421506203');
  await user.clear(within(form).getByLabelText('ISBN'));
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(useDataStore.getState().books[0].isbn).toBeUndefined());
});

describe('cover from the lookup', () => {
  const hit = { title: 'Claymore', series: 'Claymore', volume: 3, coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg', source: 'Open Library' as const };

  async function searchAndSave(prep?: (form: HTMLElement, user: ReturnType<typeof userEvent.setup>) => Promise<void>) {
    vi.mocked(lookupIsbn).mockResolvedValue(hit);
    vi.mocked(coverFromUrl).mockResolvedValue({ spine: 'data:image/webp;base64,S', front: 'data:image/webp;base64,F' });
    const { user, form, onDone } = open();
    await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
    await user.click(within(form).getByRole('button', { name: 'Cari' }));
    await within(form).findByAltText('Sampul hasil pencarian');
    await prep?.(form, user);
    await user.click(within(form).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    return form;
  }

  test('a series without a picture takes the found cover for its spine and front', async () => {
    await searchAndSave();
    expect(coverFromUrl).toHaveBeenCalledWith(hit.coverUrl, expect.any(Number));
    expect(useDataStore.getState().covers.Claymore).toBe('data:image/webp;base64,S');
    expect(useDataStore.getState().fronts.Claymore).toBe('data:image/webp;base64,F');
  });

  test('unticking keeps the series without a picture', async () => {
    await searchAndSave(async (form, user) => {
      await user.click(within(form).getByRole('checkbox', { name: /Pakai sampul ini/ }));
    });
    expect(coverFromUrl).not.toHaveBeenCalled();
    expect(useDataStore.getState().covers).toEqual({});
  });

  test('a series that already has a picture keeps it unless ticked', async () => {
    await useDataStore.getState().setCover('Claymore', 'data:image/webp;base64,OLD');
    await searchAndSave(async (form) => {
      expect(within(form).getByRole('checkbox', { name: /Pakai sampul ini/ })).not.toBeChecked();
    });
    expect(useDataStore.getState().covers.Claymore).toBe('data:image/webp;base64,OLD');
  });

  test('a cover that cannot be loaded still saves the book', async () => {
    vi.mocked(coverFromUrl).mockRejectedValue(new Error('blocked'));
    vi.mocked(lookupIsbn).mockResolvedValue(hit);
    const { user, form, onDone } = open();
    await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
    await user.click(within(form).getByRole('button', { name: 'Cari' }));
    await within(form).findByAltText('Sampul hasil pencarian');
    vi.mocked(coverFromUrl).mockRejectedValue(new Error('blocked'));
    await user.click(within(form).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(useDataStore.getState().books).toHaveLength(1);
    expect(useDataStore.getState().covers).toEqual({});
  });
});
