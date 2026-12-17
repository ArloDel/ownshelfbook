import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpeningKind } from '../../src/domain/types';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { AddOpeningMenu } from '../../src/ui/room/AddOpeningMenu';
import { OpeningPanel } from '../../src/ui/room/OpeningPanel';
import { resetAll } from './helpers';

beforeEach(resetAll);

async function panelFor(kind: OpeningKind) {
  const id = await useDataStore.getState().addOpening(kind);
  useUiStore.getState().selectOpening(id);
  render(<OpeningPanel />);
  return id;
}

test('add opening menu lists 6 kinds, adds the chosen one and selects it', async () => {
  const user = userEvent.setup();
  useUiStore.getState().setMode('isi');
  render(<AddOpeningMenu />);
  await user.click(screen.getByRole('button', { name: 'Tambah pintu/jendela' }));
  expect(screen.getAllByRole('menuitem')).toHaveLength(6);
  await user.click(screen.getByRole('menuitem', { name: 'Pintu ganda' }));
  const [o] = useDataStore.getState().openings;
  expect(o.kind).toBe('pintu-ganda');
  expect(useUiStore.getState().mode).toBe('tata');
  await waitFor(() => expect(useUiStore.getState().selectedOpeningId).toBe(o.id));
});

test('door panel has hinge, swing and width but no elevation', async () => {
  await panelFor('pintu');
  expect(screen.getByLabelText('Engsel')).toBeInTheDocument();
  expect(screen.getByLabelText('Arah buka')).toBeInTheDocument();
  expect(screen.getByLabelText('Lebar')).toBeInTheDocument();
  expect(screen.queryByLabelText('Ketinggian dari lantai')).not.toBeInTheDocument();
});

test('window panel has elevation but no hinge or swing', async () => {
  await panelFor('jendela');
  expect(screen.getByLabelText('Ketinggian dari lantai')).toBeInTheDocument();
  expect(screen.queryByLabelText('Engsel')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Arah buka')).not.toBeInTheDocument();
});

test('round window diameter sets width and height', async () => {
  const user = userEvent.setup();
  await panelFor('jendela-bulat');
  const d = screen.getByLabelText('Diameter');
  await user.clear(d);
  await user.type(d, '90{Enter}');
  const [o] = useDataStore.getState().openings;
  expect([o.widthCm, o.heightCm]).toEqual([90, 90]);
});

test('choosing another wall moves the opening', async () => {
  const user = userEvent.setup();
  await panelFor('jendela');
  await user.selectOptions(screen.getByLabelText('Dinding'), 'left');
  expect(useDataStore.getState().openings[0].wall).toBe('left');
});

test('delete removes the opening and clears the selection', async () => {
  const user = userEvent.setup();
  await panelFor('pintu');
  await user.click(screen.getByRole('button', { name: 'Hapus pintu/jendela' }));
  expect(useDataStore.getState().openings).toHaveLength(0);
  expect(useUiStore.getState().selectedOpeningId).toBeNull();
});
