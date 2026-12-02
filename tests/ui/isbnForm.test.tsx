import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lookupIsbn } from '../../src/lookup/isbnLookup';
import { useDataStore } from '../../src/store/dataStore';
import { BookForm } from '../../src/ui/collection/BookForm';
import { frontFromUrl } from '../../src/ui/collection/spineImage';
import { resetAll } from './helpers';

vi.mock('../../src/lookup/isbnLookup', () => ({
  LOOKUP_OFFLINE: 'Tidak bisa menghubungi layanan pencarian.',
  lookupIsbn: vi.fn(),
}));

vi.mock('../../src/ui/collection/spineImage', () => ({
  NOT_AN_IMAGE: 'File ini bukan gambar yang bisa dibaca.',
  loadImage: vi.fn(),
  renderFront: vi.fn(),
  frontFromUrl: vi.fn(),
}));

beforeEach(async () => {
  await resetAll();
  vi.mocked(lookupIsbn).mockReset();
  vi.mocked(frontFromUrl).mockReset();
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
    vi.mocked(frontFromUrl).mockResolvedValue('data:image/webp;base64,F');
    const { user, form, onDone } = open();
    await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
    await user.click(within(form).getByRole('button', { name: 'Cari' }));
    await within(form).findByAltText('Sampul hasil pencarian');
    await prep?.(form, user);
    await user.click(within(form).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    return form;
  }

  test('the found cover becomes the front cover of this book; the series spine is left alone', async () => {
    await searchAndSave();
    expect(frontFromUrl).toHaveBeenCalledWith(hit.coverUrl);
    const [book] = useDataStore.getState().books;
    expect(useDataStore.getState().fronts).toEqual({ [book.id]: 'data:image/webp;base64,F' });
    expect(useDataStore.getState().covers).toEqual({});
  });

  test('unticking keeps the series without a picture', async () => {
    await searchAndSave(async (form, user) => {
      await user.click(within(form).getByRole('checkbox', { name: /Pakai sampul ini/ }));
    });
    expect(frontFromUrl).not.toHaveBeenCalled();
    expect(useDataStore.getState().fronts).toEqual({});
  });

  test('a book that already has a front cover keeps it unless ticked', async () => {
    vi.mocked(lookupIsbn).mockResolvedValue(hit);
    const b = await useDataStore.getState().addBook({ title: 'Claymore', type: 'komik' });
    await useDataStore.getState().setFront(b.id, 'data:image/webp;base64,OLD');
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<BookForm book={b} onDone={onDone} />);
    const form = screen.getByRole('form', { name: 'Edit buku' });
    await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
    await user.click(within(form).getByRole('button', { name: 'Cari' }));
    expect(await within(form).findByRole('checkbox', { name: /Pakai sampul ini/ })).not.toBeChecked();
    await user.click(within(form).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(useDataStore.getState().fronts[b.id]).toBe('data:image/webp;base64,OLD');
  });

  test('a cover that cannot be loaded still saves the book', async () => {
    vi.mocked(frontFromUrl).mockRejectedValue(new Error('blocked'));
    vi.mocked(lookupIsbn).mockResolvedValue(hit);
    const { user, form, onDone } = open();
    await user.type(within(form).getByLabelText('ISBN'), '9781421506203');
    await user.click(within(form).getByRole('button', { name: 'Cari' }));
    await within(form).findByAltText('Sampul hasil pencarian');
    vi.mocked(frontFromUrl).mockRejectedValue(new Error('blocked'));
    await user.click(within(form).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(useDataStore.getState().books).toHaveLength(1);
    expect(useDataStore.getState().fronts).toEqual({});
  });
});

test('a form left while its cover is still loading stays quiet, and the cover is still saved', async () => {
  vi.mocked(lookupIsbn).mockResolvedValue({ title: 'Claymore', source: 'Open Library', coverUrl: 'https://covers.example/c.jpg' });
  let arrive = (_image: string) => {};
  vi.mocked(frontFromUrl).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  const onDone = vi.fn();
  const user = userEvent.setup();
  const { unmount } = render(<BookForm onDone={onDone} />);
  await user.type(screen.getByLabelText('ISBN'), '9781421506203');
  await user.click(screen.getByRole('button', { name: 'Cari' }));
  await screen.findByAltText('Sampul hasil pencarian');
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(frontFromUrl).toHaveBeenCalled());
  unmount();
  arrive('data:image/webp;base64,F');
  await waitFor(() => expect(Object.values(useDataStore.getState().fronts)).toEqual(['data:image/webp;base64,F']));
  await new Promise((r) => setTimeout(r, 20));
  expect(onDone).not.toHaveBeenCalled();
});
