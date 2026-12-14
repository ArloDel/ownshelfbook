import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDataStore } from '../../src/store/dataStore';
import { useUiStore } from '../../src/store/uiStore';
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
