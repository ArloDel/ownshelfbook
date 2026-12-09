import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncStatus } from '../../src/persistence/sync';
import { AccountMenu } from '../../src/ui/AccountMenu';

const auth = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string } },
  signInWithOtp: vi.fn(async (_: unknown) => ({ error: null })),
  signOut: vi.fn(async () => ({ error: null })),
}));

vi.mock('../../src/persistence/cloud', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        setTimeout(() => cb('INITIAL_SESSION', auth.session));
        return { data: { subscription: { unsubscribe() {} } } };
      },
      signInWithOtp: auth.signInWithOtp,
      signOut: auth.signOut,
    },
  },
  supabaseCloud: () => ({ pull: async () => null, push: async () => 1 }),
}));

const startSync = vi.hoisted(() => vi.fn(async () => () => {}));
vi.mock('../../src/persistence/sync', async (real) => ({ ...(await real()), startSync }));

beforeEach(() => {
  auth.session = null;
  vi.clearAllMocks();
});

test('signed out: send a sign-in link to an email', async () => {
  const user = userEvent.setup();
  render(<AccountMenu />);
  await user.click(await screen.findByRole('button', { name: 'Masuk' }));
  await user.type(screen.getByLabelText('Email'), 'saya@contoh.id');
  await user.click(screen.getByRole('button', { name: 'Kirim link masuk' }));
  expect(auth.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({ email: 'saya@contoh.id' }));
  expect(await screen.findByText(/Cek email/)).toBeInTheDocument();
  expect(startSync).not.toHaveBeenCalled();
});

test('signed in: sync starts, the status shows, and signing out works', async () => {
  auth.session = { user: { id: 'u1', email: 'saya@contoh.id' } };
  useSyncStatus.setState({ status: 'saved' });
  const user = userEvent.setup();
  render(<AccountMenu />);
  expect(await screen.findByText('Tersimpan di cloud')).toBeInTheDocument();
  expect(startSync).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: /saya@contoh\.id/ }));
  await user.click(screen.getByRole('button', { name: 'Keluar' }));
  expect(auth.signOut).toHaveBeenCalled();
});

test('offline changes are shown as not yet uploaded', async () => {
  auth.session = { user: { id: 'u1', email: 'saya@contoh.id' } };
  useSyncStatus.setState({ status: 'offline' });
  render(<AccountMenu />);
  expect(await screen.findByText('Belum terunggah (offline)')).toBeInTheDocument();
});
