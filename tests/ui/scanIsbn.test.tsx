import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lookupIsbn } from '../../src/lookup/isbnLookup';
import { BookForm } from '../../src/ui/collection/BookForm';
import { resetAll } from './helpers';

vi.mock('../../src/lookup/isbnLookup', () => ({
  LOOKUP_OFFLINE: 'Tidak bisa menghubungi layanan pencarian.',
  lookupIsbn: vi.fn(),
}));

const zxingSees = vi.hoisted(() => ({ codes: [] as string[] }));
vi.mock('barcode-detector/ponyfill', () => ({
  prepareZXingModule: vi.fn(),
  BarcodeDetector: class {
    detect = vi.fn().mockImplementation(async () => zxingSees.codes.map((rawValue) => ({ rawValue })));
  },
}));

const stop = vi.fn();

beforeEach(async () => {
  await resetAll();
  vi.mocked(lookupIsbn).mockReset();
  stop.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function detectorSeeing(...codes: string[]) {
  vi.stubGlobal(
    'BarcodeDetector',
    class {
      detect = vi.fn().mockResolvedValue(codes.map((rawValue) => ({ rawValue })));
    },
  );
}

test('no scan button without a camera', () => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
  render(<BookForm onDone={vi.fn()} />);
  expect(screen.queryByRole('button', { name: 'Scan' })).not.toBeInTheDocument();
});

test('a scanned barcode fills the ISBN, looks it up and turns the camera off', async () => {
  detectorSeeing('12345', '9781421506203');
  vi.mocked(lookupIsbn).mockResolvedValue({ title: 'Claymore', source: 'Open Library' });
  const user = userEvent.setup();
  render(<BookForm onDone={vi.fn()} />);
  const form = screen.getByRole('form', { name: 'Tambah buku' });
  await user.click(within(form).getByRole('button', { name: 'Scan' }));
  await waitFor(() => expect(lookupIsbn).toHaveBeenCalledWith('9781421506203'));
  expect(within(form).getByLabelText('ISBN')).toHaveValue('9781421506203');
  await waitFor(() => expect(within(form).getByLabelText('Judul')).toHaveValue('Claymore'));
  expect(stop).toHaveBeenCalled();
  expect(screen.queryByLabelText('Kamera')).not.toBeInTheDocument();
});

test('without a reader of its own, the browser reads the barcode with zxing', async () => {
  zxingSees.codes = ['9781421506203'];
  vi.mocked(lookupIsbn).mockResolvedValue(null);
  const user = userEvent.setup();
  render(<BookForm onDone={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Scan' }));
  await waitFor(() => expect(lookupIsbn).toHaveBeenCalledWith('9781421506203'));
});

test('a camera that is refused says so', async () => {
  detectorSeeing();
  vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new Error('denied'));
  const user = userEvent.setup();
  render(<BookForm onDone={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Scan' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Kamera tidak bisa dibuka');
});
