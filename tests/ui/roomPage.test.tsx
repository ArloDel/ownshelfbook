import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { RoomPage } from '../../src/ui/room/RoomPage';
import { resetAll } from './helpers';

vi.mock('../../src/ui/scene/Scene', () => ({ Scene: () => <div>kanvas-3d</div> }));

beforeEach(resetAll);

test('the shelf sheet appears only while a shelf is selected', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  render(<RoomPage />);
  expect(screen.queryByRole('complementary', { name: 'Pengaturan rak' })).not.toBeInTheDocument();
  expect(screen.getByText(/Klik rak untuk memilih/)).toBeInTheDocument();
  useUiStore.getState().selectShelf(id);
  const sheet = await screen.findByRole('complementary', { name: 'Pengaturan rak' });
  expect(within(sheet).getByLabelText('Nama rak')).toHaveValue('Rak 1');
});

test('in fill mode the slot sheet waits for a slot; the caption says what to do', async () => {
  const id = await useDataStore.getState().addShelf('kubus');
  useUiStore.setState({ mode: 'isi' });
  render(<RoomPage />);
  expect(screen.getByText(/Klik salah satu slot/)).toBeInTheDocument();
  expect(screen.queryByRole('complementary', { name: 'Panel slot' })).not.toBeInTheDocument();
  useUiStore.getState().selectSlot({ shelfId: id, row: 0, col: 0 });
  expect(await screen.findByRole('complementary', { name: 'Panel slot' })).toBeInTheDocument();
});

test('the unplaced sheet folds into a chip with the count and opens again', async () => {
  await useDataStore.getState().addSeries({ series: 'Naruto', type: 'komik', from: 1, to: 4 });
  const user = userEvent.setup();
  render(<RoomPage />);
  expect(screen.getByRole('region', { name: 'Belum ditata' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Sembunyikan Belum ditata' }));
  expect(screen.queryByRole('region', { name: 'Belum ditata' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Belum ditata 4' }));
  expect(screen.getByRole('region', { name: 'Belum ditata' })).toBeInTheDocument();
});

test('mode switch and room actions sit together in one floating toolbar', () => {
  render(<RoomPage />);
  const bar = screen.getByRole('toolbar', { name: 'Alat ruang' });
  expect(within(bar).getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument();
  expect(within(bar).getByRole('button', { name: 'Tambah rak' })).toBeInTheDocument();
  expect(within(bar).getByRole('button', { name: 'Ukuran ruangan' })).toBeInTheDocument();
});

describe('Jelajahi', () => {
  test('exploring clears the screen and Keluar brings it back', async () => {
    const user = userEvent.setup();
    render(<RoomPage />);
    await user.click(screen.getByRole('button', { name: 'Jelajahi' }));
    expect(screen.queryByRole('region', { name: 'Belum ditata' })).not.toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: 'Alat ruang' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keluar' }));
    expect(useUiStore.getState().exploring).toBe(false);
    expect(screen.getByRole('toolbar', { name: 'Alat ruang' })).toBeInTheDocument();
  });

  test('Esc first lets go of a pinned card, then leaves', async () => {
    const user = userEvent.setup();
    render(<RoomPage />);
    await user.click(screen.getByRole('button', { name: 'Jelajahi' }));
    act(() => useUiStore.getState().setExploreCard({ bookId: 'x', x: 0, y: 0, pinned: true }));
    await user.keyboard('{Escape}');
    expect(useUiStore.getState()).toMatchObject({ exploring: true, exploreCard: null });
    await user.keyboard('{Escape}');
    expect(useUiStore.getState().exploring).toBe(false);
  });

  test('the stool button and Space step up and down; Space in a field does not', async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="ketik" />
        <RoomPage />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Jelajahi' }));
    await user.click(screen.getByRole('button', { name: 'Naik bangku' }));
    expect(useUiStore.getState().onStool).toBe(true);
    expect(screen.getByRole('button', { name: 'Turun' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Turun' }));
    expect(useUiStore.getState().onStool).toBe(false);
    screen.getByRole('button', { name: 'Naik bangku' }).blur();
    await user.keyboard(' ');
    expect(useUiStore.getState().onStool).toBe(true);
    await user.click(screen.getByLabelText('ketik'));
    await user.keyboard(' ');
    expect(useUiStore.getState().onStool).toBe(true);
  });

  test('N switches the night light; not while typing or with Ctrl', async () => {
    useUiStore.setState({ exploring: true, night: false });
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="ketik" />
        <RoomPage />
      </>,
    );
    await user.keyboard('n');
    expect(useUiStore.getState().night).toBe(true);
    await user.keyboard('{Control>}n{/Control}');
    expect(useUiStore.getState().night).toBe(true);
    await user.click(screen.getByLabelText('ketik'));
    await user.keyboard('n');
    expect(useUiStore.getState().night).toBe(true);
  });

  test('L switches shelf spotlights', async () => {
    useUiStore.setState({ exploring: true, spot: false });
    const user = userEvent.setup();
    render(<RoomPage />);
    await user.keyboard('l');
    expect(useUiStore.getState().spot).toBe(true);
    await user.keyboard('l');
    expect(useUiStore.getState().spot).toBe(false);
  });

  test('an aiming mark sits in the middle only while the mouse is locked', () => {
    useUiStore.setState({ exploring: true });
    const { container } = render(<RoomPage />);
    expect(container.querySelector('.explore-aim')).toBeNull();
    const lockTo = (el: Element | null) => {
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, value: el });
      act(() => void document.dispatchEvent(new Event('pointerlockchange')));
    };
    lockTo(document.body);
    expect(container.querySelector('.explore-aim')).not.toBeNull();
    lockTo(null);
    expect(container.querySelector('.explore-aim')).toBeNull();
  });

  test('no buttons while exploring: the hint names the keys instead', () => {
    useUiStore.setState({ exploring: true });
    render(<RoomPage />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    const hint = screen.getByText(/Space bangku/);
    expect(hint).toHaveTextContent('N malam');
    expect(hint).toHaveTextContent('L sorot');
    expect(hint).toHaveTextContent('Q keluar');
  });

  test('Q leaves', async () => {
    useUiStore.setState({ exploring: true });
    const user = userEvent.setup();
    render(<RoomPage />);
    await user.keyboard('q');
    expect(useUiStore.getState().exploring).toBe(false);
  });
});

test('the night light button turns the room dark and back', async () => {
  useUiStore.setState({ night: false });
  const user = userEvent.setup();
  render(<RoomPage />);
  const toolbar = screen.getByRole('toolbar', { name: 'Alat ruang' });
  await user.click(within(toolbar).getByRole('button', { name: 'Lampu malam' }));
  expect(useUiStore.getState().night).toBe(true);
  expect(within(toolbar).getByRole('button', { name: 'Lampu malam' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(within(toolbar).getByRole('button', { name: 'Lampu malam' }));
  expect(useUiStore.getState().night).toBe(false);
});

test('the spotlight button turns shelf spotlights on and off', async () => {
  useUiStore.setState({ spot: false });
  const user = userEvent.setup();
  render(<RoomPage />);
  const toolbar = screen.getByRole('toolbar', { name: 'Alat ruang' });
  await user.click(within(toolbar).getByRole('button', { name: 'Sorot rak' }));
  expect(useUiStore.getState().spot).toBe(true);
  expect(within(toolbar).getByRole('button', { name: 'Sorot rak' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(within(toolbar).getByRole('button', { name: 'Sorot rak' }));
  expect(useUiStore.getState().spot).toBe(false);
});

test('the night light can be switched while exploring', async () => {
  useUiStore.setState({ exploring: true, night: false });
  const user = userEvent.setup();
  render(<RoomPage />);
  await user.click(screen.getByRole('button', { name: 'Lampu malam' }));
  expect(useUiStore.getState()).toMatchObject({ night: true, exploring: true });
  expect(screen.getByRole('button', { name: 'Lampu malam' })).toHaveAttribute('aria-pressed', 'true');
});

test('shelf spotlights can be switched while exploring', async () => {
  useUiStore.setState({ exploring: true, spot: false });
  const user = userEvent.setup();
  render(<RoomPage />);
  await user.click(screen.getByRole('button', { name: 'Sorot rak' }));
  expect(useUiStore.getState()).toMatchObject({ spot: true, exploring: true });
  expect(screen.getByRole('button', { name: 'Sorot rak' })).toHaveAttribute('aria-pressed', 'true');
});
