import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Book } from '../../src/domain/types';
import { findCover } from '../../src/lookup/coverSearch';
import { useDataStore } from '../../src/store/dataStore';
import { SeriesDetail } from '../../src/ui/collection/SeriesDetail';
import { frontFromUrl } from '../../src/ui/collection/spineImage';
import { resetAll } from './helpers';

vi.mock('../../src/lookup/coverSearch', () => ({ SEARCH_PAUSE_MS: 0, findCover: vi.fn() }));
vi.mock('../../src/ui/collection/spineImage', () => ({
  NOT_AN_IMAGE: 'File ini bukan gambar yang bisa dibaca.',
  loadImage: vi.fn(),
  renderFront: vi.fn(),
  frontFromUrl: vi.fn(),
}));

const data = () => useDataStore.getState();
const vol = (n: number) => data().books.find((b) => b.volume === n)!;
const fronts = () => Object.fromEntries(data().books.filter((b) => data().fronts[b.id]).map((b) => [b.volume, data().fronts[b.id]]));
const asked = () => vi.mocked(findCover).mock.calls.map(([b]) => b.volume);

beforeEach(async () => {
  await resetAll();
  vi.mocked(findCover).mockReset().mockImplementation(async (b: Book) => `url-${b.volume}`);
  vi.mocked(frontFromUrl).mockReset().mockImplementation(async (url: string) => `data:image/webp;base64,${url}`);
  await data().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 4 });
});

function open() {
  const user = userEvent.setup();
  return { user, ...render(<SeriesDetail name="Naruto" onBack={() => {}} />) };
}
const start = () => screen.getByRole('button', { name: 'Cari sampul' });

/** A promise to settle by hand, to look at the page halfway. */
function gate<T>() {
  let open!: (v: T) => void;
  const promise = new Promise<T>((r) => (open = r));
  return { promise, open };
}

test('fills every volume without a cover, in order, and never replaces one', async () => {
  await data().setFront(vol(2).id, 'data:image/webp;base64,MINE');
  const { user } = open();
  await user.click(start());
  expect(await screen.findByText('3 sampul dipasang.')).toBeInTheDocument();
  expect(asked()).toEqual([1, 3, 4]);
  expect(fronts()).toEqual({
    1: 'data:image/webp;base64,url-1',
    2: 'data:image/webp;base64,MINE',
    3: 'data:image/webp;base64,url-3',
    4: 'data:image/webp;base64,url-4',
  });
  expect(screen.queryByRole('button', { name: 'Cari sampul' })).toBeNull();
});

test('names the volumes without a result; a picture that will not load counts as one', async () => {
  vi.mocked(findCover).mockImplementation(async (b) => (b.volume === 2 ? null : `url-${b.volume}`));
  vi.mocked(frontFromUrl).mockImplementation(async (url) => {
    if (url === 'url-3') throw new Error('blocked');
    return 'data:image/webp;base64,X';
  });
  const { user } = open();
  await user.click(start());
  expect(await screen.findByText('2 sampul dipasang. Tidak ketemu: vol 2–3.')).toBeInTheDocument();
  expect(start()).toBeInTheDocument();
});

test('a service that gives no answer stops the search and keeps what was found', async () => {
  vi.mocked(findCover).mockImplementation(async (b) => {
    if (b.volume === 2) throw new Error('Layanan pencarian sedang sibuk. Coba lagi nanti.');
    return `url-${b.volume}`;
  });
  const { user } = open();
  await user.click(start());
  expect(await screen.findByRole('alert')).toHaveTextContent('sedang sibuk');
  expect(asked()).toEqual([1, 2]);
  expect(Object.keys(fronts())).toEqual(['1']);
});

test('shows the progress, and Berhenti stops before the next book', async () => {
  const g = gate<string | null>();
  vi.mocked(findCover).mockReturnValueOnce(g.promise);
  const { user } = open();
  await user.click(start());
  expect(screen.getByText('Mencari sampul 1 dari 4…')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Berhenti' }));
  await act(async () => g.open('url-1'));
  await waitFor(() => expect(start()).toBeInTheDocument());
  expect(asked()).toEqual([1]);
  expect(fronts()).toEqual({});
});

test('leaving the page stops the search', async () => {
  const g = gate<string | null>();
  vi.mocked(findCover).mockReturnValueOnce(g.promise);
  const { user, unmount } = open();
  await user.click(start());
  unmount();
  g.open('url-1');
  await new Promise((r) => setTimeout(r, 30));
  expect(asked()).toEqual([1]);
  expect(fronts()).toEqual({});
});

test('a cover added by hand, or a book deleted, while its search runs is respected', async () => {
  const [a, b] = [gate<string | null>(), gate<string | null>()];
  vi.mocked(findCover).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
  const second = vol(2).id;
  const { user } = open();
  await user.click(start());
  await act(() => data().setFront(vol(1).id, 'data:image/webp;base64,MINE'));
  await act(async () => a.open('url-1'));
  await waitFor(() => expect(asked()).toEqual([1, 2]));
  await act(() => data().deleteBooks([second]));
  await act(async () => b.open('url-2'));
  expect(await screen.findByText('2 sampul dipasang.')).toBeInTheDocument();
  expect(fronts()[1]).toBe('data:image/webp;base64,MINE');
  expect(data().fronts[second]).toBeUndefined();
});

test('a cover that cannot be saved stops the search', async () => {
  const setFront = data().setFront;
  useDataStore.setState({ setFront: async () => {} });
  try {
    const { user } = open();
    await user.click(start());
    expect(await screen.findByRole('alert')).toHaveTextContent('tidak bisa disimpan');
    expect(asked()).toEqual([1]);
  } finally {
    useDataStore.setState({ setFront });
  }
});
