import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { CollectionPage } from '../../src/ui/collection/CollectionPage';
import { renderSpine } from '../../src/ui/collection/spineImage';
import { resetAll } from './helpers';

vi.mock('../../src/ui/collection/spineImage', () => ({
  NOT_AN_IMAGE: 'File ini bukan gambar yang bisa dibaca.',
  loadImage: vi.fn(async (f: Blob) => {
    if (!f.type.startsWith('image/')) throw new Error('File ini bukan gambar yang bisa dibaca.');
    return { naturalWidth: 1000, naturalHeight: 1500 };
  }),
  renderSpine: vi.fn(() => 'data:image/webp;base64,SPINE'),
  renderFront: vi.fn(() => 'data:image/webp;base64,FRONT'),
}));

beforeEach(async () => {
  await resetAll();
  vi.mocked(renderSpine).mockClear();
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
});

const png = () => new File(['x'], 'naruto.png', { type: 'image/png' });

async function openDialog() {
  // The file input accepts image/* only; let a wrong file through to test the dialog's own check.
  const user = userEvent.setup({ applyAccept: false });
  render(<CollectionPage />);
  await user.click(screen.getByRole('button', { name: 'Gambar seri Naruto' }));
  return { user, dialog: await screen.findByRole('dialog', { name: 'Gambar seri — Naruto' }) };
}

test('pick a picture, preview it, and save it for the whole series', async () => {
  const { user, dialog } = await openDialog();
  await user.upload(within(dialog).getByLabelText('Pilih file punggung'), png());
  expect(await within(dialog).findByAltText('Pratinjau punggung')).toHaveAttribute('src', 'data:image/webp;base64,SPINE');
  await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(useDataStore.getState().covers.Naruto).toBe('data:image/webp;base64,SPINE'));
  // The dialog closes after the save finishes, which can lag the image appearing in the store.
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(within(screen.getByRole('button', { name: 'Gambar seri Naruto' })).getByRole('img')).toBeInTheDocument();
});

test('the strip follows the series shape and the crop slider', async () => {
  const { user, dialog } = await openDialog();
  await user.upload(within(dialog).getByLabelText('Pilih file punggung'), png());
  await within(dialog).findByAltText('Pratinjau punggung');
  const [, ratio, pos] = vi.mocked(renderSpine).mock.calls.at(-1)!;
  expect(ratio).toBeCloseTo(1.5 / 18);
  expect(pos).toBe(0.5);
  fireEvent.change(within(dialog).getByLabelText('Posisi potongan'), { target: { value: '20' } });
  await waitFor(() => expect(vi.mocked(renderSpine).mock.calls.at(-1)![2]).toBe(0.2));
});

test('a file that is not a picture is refused and nothing is saved', async () => {
  const { user, dialog } = await openDialog();
  await user.upload(within(dialog).getByLabelText('Pilih file punggung'), new File(['%PDF'], 'a.pdf', { type: 'application/pdf' }));
  expect(await within(dialog).findByText('File ini bukan gambar yang bisa dibaca.')).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Simpan' })).toBeDisabled();
  expect(useDataStore.getState().covers).toEqual({});
});

test('a saved picture can be removed', async () => {
  await useDataStore.getState().setCover('Naruto', 'data:image/webp;base64,OLD');
  const { user, dialog } = await openDialog();
  await user.click(within(dialog).getByRole('button', { name: 'Hapus punggung' }));
  await waitFor(() => expect(useDataStore.getState().covers).toEqual({}));
});

test('a picture can be pasted', async () => {
  const { dialog } = await openDialog();
  fireEvent.paste(within(dialog).getByText(/tempel \(Ctrl\+V\)/), { clipboardData: { files: [png()] } });
  expect(await within(dialog).findByAltText('Pratinjau punggung')).toBeInTheDocument();
});

test('Ctrl+V works anywhere in the dialog, not only on the drop area', async () => {
  const { dialog } = await openDialog();
  fireEvent.paste(dialog, { clipboardData: { files: [png()] } });
  expect(await within(dialog).findByAltText('Pratinjau punggung')).toBeInTheDocument();
});

test('the spine picture does not touch the front cover', async () => {
  const { user, dialog } = await openDialog();
  await user.upload(within(dialog).getByLabelText('Pilih file punggung'), png());
  await within(dialog).findByAltText('Pratinjau punggung');
  expect(within(dialog).queryByAltText('Pratinjau sampul')).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(useDataStore.getState().covers.Naruto).toBe('data:image/webp;base64,SPINE'));
  expect(useDataStore.getState().fronts).toEqual({});
});

test('the front cover takes its own picture and is saved on its own', async () => {
  const { user, dialog } = await openDialog();
  await user.upload(within(dialog).getByLabelText('Pilih file sampul'), png());
  expect(await within(dialog).findByAltText('Pratinjau sampul')).toHaveAttribute('src', 'data:image/webp;base64,FRONT');
  expect(renderSpine).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(useDataStore.getState().fronts.Naruto).toBe('data:image/webp;base64,FRONT'));
  expect(useDataStore.getState().covers).toEqual({});
});

test('a front cover can be dropped on its own area', async () => {
  const { dialog } = await openDialog();
  fireEvent.drop(within(dialog).getByRole('group', { name: 'Sampul depan' }), { dataTransfer: { files: [png()] } });
  expect(await within(dialog).findByAltText('Pratinjau sampul')).toBeInTheDocument();
  expect(within(dialog).queryByAltText('Pratinjau punggung')).not.toBeInTheDocument();
});

test('removing the front cover keeps the spine, and the other way round', async () => {
  await useDataStore.getState().setCover('Naruto', 'data:image/webp;base64,OLD');
  await useDataStore.getState().setFront('Naruto', 'data:image/webp;base64,OLDFRONT');
  const { user, dialog } = await openDialog();
  await user.click(within(dialog).getByRole('button', { name: 'Hapus sampul' }));
  await waitFor(() => expect(useDataStore.getState().fronts).toEqual({}));
  expect(useDataStore.getState().covers.Naruto).toBe('data:image/webp;base64,OLD');
  await user.click(within(dialog).getByRole('button', { name: 'Hapus punggung' }));
  await waitFor(() => expect(useDataStore.getState().covers).toEqual({}));
});

test('a saved front cover shows when the dialog opens again', async () => {
  await useDataStore.getState().setFront('Naruto', 'data:image/webp;base64,OLDFRONT');
  const { dialog } = await openDialog();
  expect(within(dialog).getByAltText('Pratinjau sampul')).toHaveAttribute('src', 'data:image/webp;base64,OLDFRONT');
});
