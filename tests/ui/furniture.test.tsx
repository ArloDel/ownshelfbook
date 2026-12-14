import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
import { FurniturePanel } from '../../src/ui/room/FurniturePanel';
import { AddFurnitureMenu } from '../../src/ui/room/AddFurnitureMenu';
import { resetAll } from './helpers';

beforeEach(resetAll);

test('add furniture menu adds the chosen kind and selects it', async () => {
  const user = userEvent.setup();
  render(<AddFurnitureMenu />);
  await user.click(screen.getByRole('button', { name: 'Tambah furnitur' }));
  expect(screen.getAllByRole('menuitem')).toHaveLength(10);
  await user.click(screen.getByRole('menuitem', { name: 'Sofa' }));
  const [f] = useDataStore.getState().furniture;
  expect(f.kind).toBe('sofa');
  await waitFor(() => expect(useUiStore.getState().selectedFurnitureId).toBe(f.id));
});

test('furniture panel edits size, rotation and deletes', async () => {
  const user = userEvent.setup();
  const id = await useDataStore.getState().addFurniture('meja');
  useUiStore.getState().selectFurniture(id);
  render(<FurniturePanel />);
  expect(screen.getByText('Meja')).toBeInTheDocument();
  const w = screen.getByLabelText('Lebar');
  await user.clear(w);
  await user.type(w, '150{Enter}');
  expect(useDataStore.getState().furniture[0].widthCm).toBe(150);
  await user.click(screen.getByRole('button', { name: 'Putar kanan 15°' }));
  expect(useDataStore.getState().furniture[0].rotationY).toBe(15);
  await user.click(screen.getByRole('button', { name: 'Hapus furnitur' }));
  expect(useDataStore.getState().furniture).toHaveLength(0);
  expect(useUiStore.getState().selectedFurnitureId).toBeNull();
});
