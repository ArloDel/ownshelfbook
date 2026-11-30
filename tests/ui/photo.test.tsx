import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoomPage } from '../../src/ui/room/RoomPage';
import { photoFileName, setPhotoTaker } from '../../src/ui/scene/photo';
import { resetAll } from './helpers';

vi.mock('../../src/ui/scene/Scene', () => ({ Scene: () => <div>kanvas-3d</div> }));

beforeEach(resetAll);

function captureDownloads() {
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return names;
}

afterEach(() => vi.restoreAllMocks());

test('Foto rak saves what the 3D view shows as a dated PNG', async () => {
  const names = captureDownloads();
  const taker = vi.fn(async () => new Blob(['png'], { type: 'image/png' }));
  const stop = setPhotoTaker(taker);
  const user = userEvent.setup();
  render(<RoomPage />);
  await user.click(screen.getByRole('button', { name: 'Foto rak' }));
  expect(taker).toHaveBeenCalledOnce();
  expect(names).toEqual([expect.stringMatching(/^ownshelfbook-rak-\d{4}-\d{2}-\d{2}\.png$/)]);
  stop();
});

test('without a 3D view nothing is saved and the viewer is told', async () => {
  const names = captureDownloads();
  const user = userEvent.setup();
  render(<RoomPage />);
  await user.click(screen.getByRole('button', { name: 'Foto rak' }));
  expect(names).toEqual([]);
  expect(await screen.findByRole('alert')).toHaveTextContent('Foto gagal dibuat');
});

test('stopping a taker only clears it if it is still the current one', async () => {
  const first = setPhotoTaker(async () => null);
  const second = vi.fn(async () => new Blob(['png']));
  const stopSecond = setPhotoTaker(second);
  first();
  const names = captureDownloads();
  const user = userEvent.setup();
  render(<RoomPage />);
  await user.click(screen.getByRole('button', { name: 'Foto rak' }));
  expect(second).toHaveBeenCalledOnce();
  expect(names).toHaveLength(1);
  stopSecond();
});

test('photo file name carries the date', () => {
  expect(photoFileName(new Date(2026, 10, 30))).toBe('ownshelfbook-rak-2026-11-30.png');
});
