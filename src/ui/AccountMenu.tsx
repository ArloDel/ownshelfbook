import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase, supabaseCloud } from '../persistence/cloud';
import { forgetSync, startSync, useSyncStatus, type SyncStatus } from '../persistence/sync';
import { useDataStore } from '../store/dataStore';

const STATUS_TEXT: Record<SyncStatus, string> = {
  off: '',
  saving: 'Menyimpan…',
  saved: 'Tersimpan di cloud',
  offline: 'Belum terunggah (offline)',
};

interface User {
  id: string;
  email?: string;
}

/** Sign in with an email link to keep the library in the cloud. Hidden when Supabase is not set up. */
export function AccountMenu() {
  const [user, setUser] = useState<User | null>(null);
  const status = useSyncStatus((s) => s.status);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') forgetSync();
      setUser(session ? { id: session.user.id, email: session.user.email } : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    // Not inside onAuthStateChange: a Supabase call awaited there can hang the client.
    const stop = startSync(useDataStore, supabaseCloud(userId));
    return () => void stop.then((s) => s());
  }, [userId]);

  if (!supabase) return null;
  return (
    <div className="row account">
      {user && status !== 'off' && (
        <span role="status" className={`sync-status ${status}`}>
          {STATUS_TEXT[status]}
        </span>
      )}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="font-normal text-muted-foreground">
            {user ? (user.email ?? 'Akun') : 'Masuk'}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72">
          {user ? <SignedIn email={user.email} /> : <SignInForm />}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function SignedIn({ email }: { email?: string }) {
  return (
    <div className="grid gap-3">
      <p className="text-sm">Masuk sebagai {email}. Data di perangkat ini tetap ada setelah keluar.</p>
      <Button variant="outline" onClick={() => void supabase!.auth.signOut()}>
        Keluar
      </Button>
    </div>
  );
}

function SignInForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    setError(null);
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
    if (error) {
      setError(error.message);
      setState('idle');
    } else setState('sent');
  }

  if (state === 'sent') return <p className="text-sm">Cek email {email} dan buka link masuk di browser ini.</p>;
  return (
    <form className="grid gap-3" onSubmit={(e) => void send(e)}>
      <p className="text-sm text-muted-foreground">Masuk untuk menyimpan perpustakaan di cloud dan membukanya di perangkat lain.</p>
      <div className="grid gap-1.5">
        <Label htmlFor="account-email">Email</Label>
        <Input id="account-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? 'Mengirim…' : 'Kirim link masuk'}
      </Button>
    </form>
  );
}
