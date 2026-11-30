import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { UnplacedList } from '../../src/ui/room/UnplacedList';
import { resetAll } from './helpers';

beforeEach(resetAll);

async function setup() {
  const s = useDataStore.getState();
  const id = await s.addShelf('dinding');
  const books = await s.addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 4 });
  await s.placeBooks([books[0].id, books[1].id], { shelfId: id, row: 1, col: 0 });
  const user = userEvent.setup();
  render(<UnplacedList />);
  return { id, user, books };
}

const suggestions = () => screen.getByRole('group', { name: 'Saran tempat' });

test('no suggestions until books are picked', async () => {
  await setup();
  expect(screen.queryByRole('group', { name: 'Saran tempat' })).not.toBeInTheDocument();
});

test('picked books get slots where they all fit, the same series first', async () => {
  const { user } = await setup();
  await user.click(screen.getByRole('checkbox', { name: 'Pilih semua Naruto' }));
  const buttons = within(suggestions()).getAllByRole('button');
  expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Taruh di Rak 1 T2K1', 'Taruh di Rak 1 T1K1']);
  expect(buttons[0]).toHaveTextContent('seri sama');
});

test('a suggestion places the books there and opens that slot', async () => {
  const { id, user, books } = await setup();
  await user.click(screen.getByRole('checkbox', { name: 'Pilih semua Naruto' }));
  await user.click(within(suggestions()).getByRole('button', { name: 'Taruh di Rak 1 T2K1' }));
  await waitFor(() => expect(useDataStore.getState().books.every((b) => b.placement?.row === 1)).toBe(true));
  const placed = useDataStore.getState().books.find((b) => b.id === books[3].id)!;
  expect(placed.placement).toMatchObject({ shelfId: id, row: 1, col: 0, layer: 'depan' });
  const ui = useUiStore.getState();
  expect(ui.checkedBookIds).toEqual([]);
  expect(ui.mode).toBe('isi');
  expect(ui.selectedSlot).toEqual({ shelfId: id, row: 1, col: 0 });
  expect(ui.slotLayer).toBe('depan');
  expect(ui.focusShelfId).toBe(id);
});

test('books that fit nowhere say so', async () => {
  const s = useDataStore.getState();
  await s.addShelf('dinding');
  await s.addBook({ title: 'Atlas', type: 'buku', heightCm: 40 });
  const user = userEvent.setup();
  render(<UnplacedList />);
  await user.click(screen.getByRole('checkbox', { name: 'Atlas' }));
  expect(within(suggestions()).getByText('Tidak ada slot yang muat untuk semua buku ini.')).toBeInTheDocument();
});
