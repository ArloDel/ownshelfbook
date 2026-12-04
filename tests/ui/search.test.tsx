import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { SearchBox } from '../../src/ui/SearchBox';
import { resetAll } from './helpers';

beforeEach(resetAll);

test('choosing a placed book focuses its shelf on the room page', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  const [b1, b2] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 2 });
  await useDataStore.getState().placeBooks([b2.id], { shelfId: id, row: 1, col: 2 });
  useUiStore.setState({ page: 'collection' });
  const user = userEvent.setup();
  render(<SearchBox />);
  await user.type(screen.getByRole('combobox', { name: 'Cari buku' }), 'naruto 2');
  const option = await screen.findByRole('option', { name: /Naruto 2.*Rak 1 T2K3/ });
  await user.click(option);
  expect(useUiStore.getState()).toMatchObject({ page: 'room', highlightBookId: b2.id, focusShelfId: id, mode: 'isi' });
  expect(useUiStore.getState().selectedSlot).toEqual({ shelfId: id, row: 1, col: 2 });
  void b1;
});

test('choosing an unplaced book filters the unplaced list', async () => {
  const [b1] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 1 });
  const user = userEvent.setup();
  render(<SearchBox />);
  await user.type(screen.getByRole('combobox', { name: 'Cari buku' }), 'naruto');
  await user.click(await screen.findByRole('option', { name: /Naruto 1.*Belum ditata/ }));
  expect(useUiStore.getState()).toMatchObject({ page: 'room', highlightBookId: b1.id, unplacedFilter: 'Naruto 1' });
});

test('choosing a back-layer book opens the back layer of its slot', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  const [b] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 1 });
  await useDataStore.getState().placeBooks([b.id], { shelfId: id, row: 0, col: 1 }, 'belakang');
  const user = userEvent.setup();
  render(<SearchBox />);
  await user.type(screen.getByRole('combobox', { name: 'Cari buku' }), 'naruto 1');
  await user.click(await screen.findByRole('option', { name: /Naruto 1.*Rak 1 T1K2 belakang/ }));
  expect(useUiStore.getState().selectedSlot).toEqual({ shelfId: id, row: 0, col: 1 });
  expect(useUiStore.getState().slotLayer).toBe('belakang');
});

test('choosing a series opens it in the collection', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const user = userEvent.setup();
  render(<SearchBox />);
  const box = screen.getByRole('combobox', { name: 'Cari buku' });
  await user.type(box, 'naruto');
  await user.click(await screen.findByRole('option', { name: /Seri: Naruto · 3 buku/ }));
  expect(useUiStore.getState()).toMatchObject({ page: 'collection', openSeries: 'Naruto', collectionQuery: '' });
  expect(box).toHaveValue('');
});

test('enter on a volume query still opens that volume', async () => {
  const [, b2] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const user = userEvent.setup();
  render(<SearchBox />);
  await user.type(screen.getByRole('combobox', { name: 'Cari buku' }), 'naruto 2{Enter}');
  expect(useUiStore.getState()).toMatchObject({ page: 'room', highlightBookId: b2.id });
});

test('enter on a series name opens the series first', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 3 });
  const user = userEvent.setup();
  render(<SearchBox />);
  await user.type(screen.getByRole('combobox', { name: 'Cari buku' }), 'naruto{Enter}');
  expect(useUiStore.getState()).toMatchObject({ page: 'collection', openSeries: 'Naruto' });
});

test('the found book stays lit until the user moves on', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  const [b] = await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 1 });
  await useDataStore.getState().placeBooks([b.id], { shelfId: id, row: 0, col: 0 });
  // Only setTimeout is faked: the database needs its own timers.
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<SearchBox />);
    await user.type(screen.getByRole('combobox', { name: 'Cari buku' }), 'naruto 1{Enter}');
    vi.advanceTimersByTime(10_000);
    expect(useUiStore.getState().highlightBookId).toBe(b.id);
  } finally {
    vi.useRealTimers();
  }
});
