import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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

type CloudModule = typeof import('../persistence/cloud');

/**
 * Sign in with an email link to keep the library in the cloud. Hidden when Supabase is not set up.
 * Supabase is a large part of the app's code, so it loads after the page shows.
 */
export function AccountMenu() {
  const [cloud, setCloud] = useState<CloudModule | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const status = useSyncStatus((s) => s.status);

  useEffect(() => {
    let off = () => {};
    let gone = false;
    void import('../persistence/cloud').then((mod) => {
      if (gone || !mod.supabase) return;
      setCloud(mod);
      const { data } = mod.supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') forgetSync();
        setUser(session ? { id: session.user.id, email: session.user.email } : null);
      });
      off = () => data.subscription.unsubscribe();
    });
    return () => {
      gone = true;
      off();
    };
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId || !cloud) return;
    // Not inside onAuthStateChange: a Supabase call awaited there can hang the client.
    const stop = startSync(useDataStore, cloud.supabaseCloud(userId));
    return () => void stop.then((s) => s());
  }, [userId, cloud]);

  const client = cloud?.supabase;
  if (!client) return null;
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
          {user ? <SignedIn client={client} email={user.email} /> : <SignInForm client={client} />}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function SignedIn({ client, email }: { client: SupabaseClient; email?: string }) {
  return (
    <div className="grid gap-3">
      <p className="text-sm">Masuk sebagai {email}. Data di perangkat ini tetap ada setelah keluar.</p>
      <Button variant="outline" onClick={() => void client.auth.signOut()}>
        Keluar
      </Button>
    </div>
  );
}

function SignInForm({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState('sending');
    setError(null);
    const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } });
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
