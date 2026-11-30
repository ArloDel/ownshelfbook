import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { BookForm } from '../../src/ui/collection/BookForm';
import { resetAll } from './helpers';

vi.mock('../../src/ui/collection/spineImage', () => ({
  NOT_AN_IMAGE: 'File ini bukan gambar yang bisa dibaca.',
  loadImage: vi.fn(async (f: Blob) => {
    if (!f.type.startsWith('image/')) throw new Error('File ini bukan gambar yang bisa dibaca.');
    return { naturalWidth: 300, naturalHeight: 450 };
  }),
  renderFront: vi.fn(() => 'data:image/webp;base64,FRONT'),
  frontFromUrl: vi.fn(),
}));

beforeEach(resetAll);

const png = () => new File(['x'], 'sampul.png', { type: 'image/png' });

test('a new book takes its own front cover', async () => {
  const onDone = vi.fn();
  const user = userEvent.setup({ applyAccept: false });
  render(<BookForm onDone={onDone} />);
  const form = screen.getByRole('form', { name: 'Tambah buku' });
  await user.type(within(form).getByLabelText('Judul'), 'Naruto');
  await user.upload(within(form).getByLabelText('Pilih sampul depan'), png());
  expect(await within(form).findByAltText('Sampul depan')).toHaveAttribute('src', 'data:image/webp;base64,FRONT');
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  const [book] = useDataStore.getState().books;
  expect(useDataStore.getState().fronts).toEqual({ [book.id]: 'data:image/webp;base64,FRONT' });
});

test('two volumes of one series keep different front covers', async () => {
  const [v1, v2] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
  await useDataStore.getState().setFront(v1.id, 'data:image/webp;base64,V1');
  const user = userEvent.setup();
  render(<BookForm book={v2} onDone={vi.fn()} />);
  const form = screen.getByRole('form', { name: 'Edit buku' });
  expect(within(form).queryByAltText('Sampul depan')).not.toBeInTheDocument();
  await user.upload(within(form).getByLabelText('Pilih sampul depan'), png());
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(useDataStore.getState().fronts[v2.id]).toBe('data:image/webp;base64,FRONT'));
  expect(useDataStore.getState().fronts[v1.id]).toBe('data:image/webp;base64,V1');
});

test('editing shows the saved front cover and can remove it', async () => {
  const b = await useDataStore.getState().addBook({ title: 'A', type: 'buku' });
  await useDataStore.getState().setFront(b.id, 'data:image/webp;base64,OLD');
  const user = userEvent.setup();
  render(<BookForm book={b} onDone={vi.fn()} />);
  const form = screen.getByRole('form', { name: 'Edit buku' });
  expect(within(form).getByAltText('Sampul depan')).toHaveAttribute('src', 'data:image/webp;base64,OLD');
  await user.click(within(form).getByRole('button', { name: 'Hapus sampul' }));
  expect(within(form).queryByAltText('Sampul depan')).not.toBeInTheDocument();
  await user.click(within(form).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(useDataStore.getState().fronts).toEqual({}));
});

test('saving without touching the front cover keeps it', async () => {
  const b = await useDataStore.getState().addBook({ title: 'A', type: 'buku' });
  await useDataStore.getState().setFront(b.id, 'data:image/webp;base64,OLD');
  const onDone = vi.fn();
  const user = userEvent.setup();
  render(<BookForm book={b} onDone={onDone} />);
  await user.click(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  expect(useDataStore.getState().fronts[b.id]).toBe('data:image/webp;base64,OLD');
});

test('a file that is not a picture is refused', async () => {
  const user = userEvent.setup({ applyAccept: false });
  render(<BookForm onDone={vi.fn()} />);
  const form = screen.getByRole('form', { name: 'Tambah buku' });
  await user.upload(within(form).getByLabelText('Pilih sampul depan'), new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }));
  expect(await within(form).findByRole('alert')).toHaveTextContent('bukan gambar');
});
