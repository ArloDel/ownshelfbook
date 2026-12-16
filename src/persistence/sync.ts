import { create } from 'zustand';
import { backupFileName } from '../domain/backup';
import type { DataState } from '../store/dataStore';
import { downloadBlob } from '../ui/common/download';
import type { Cloud } from './cloud';

export interface LocalSync {
  /** Local changes not yet uploaded. */
  dirty: boolean;
  /** `updatedAt` of the cloud row this device last pushed or pulled; null if never. */
  syncedAt: number | null;
}

// ponytail: the whole library, last save wins. Merge per book if it is often edited on two devices at once.
export function decide(local: LocalSync, cloud: { updatedAt: number } | null): 'push' | 'pull' | 'none' {
  if (!cloud || local.dirty) return 'push';
  if (local.syncedAt === null || cloud.updatedAt > local.syncedAt) return 'pull';
  return 'none';
}

export type SyncStatus = 'off' | 'saving' | 'saved' | 'offline';
export const useSyncStatus = create<{ status: SyncStatus }>(() => ({ status: 'off' }));
const setStatus = (status: SyncStatus) => useSyncStatus.setState({ status });

const DIRTY_KEY = 'ownshelfbook.sync.dirty';
const SYNCED_KEY = 'ownshelfbook.sync.syncedAt';

const readLocal = (): LocalSync => {
  const at = localStorage.getItem(SYNCED_KEY);
  return { dirty: localStorage.getItem(DIRTY_KEY) === '1', syncedAt: at === null ? null : Number(at) };
};
const setDirty = (dirty: boolean) => localStorage.setItem(DIRTY_KEY, dirty ? '1' : '0');
const setSynced = (at: number) => {
  localStorage.setItem(SYNCED_KEY, String(at));
  setDirty(false);
};

/** After signing out: the next sign-in, maybe to another account, starts fresh. */
export function forgetSync() {
  localStorage.removeItem(DIRTY_KEY);
  localStorage.removeItem(SYNCED_KEY);
  setStatus('off');
}

interface Store {
  getState(): DataState;
  subscribe(fn: (s: DataState, prev: DataState) => void): () => void;
}

// ponytail: Rec cast only until the store has `openings` (Task 6); then index DataState directly.
type Rec = Record<string, unknown>;
const DATA_KEYS = ['room', 'shelves', 'furniture', 'openings', 'books', 'covers', 'fronts', 'lastPublished'] as const;
const PUSH_DELAY_MS = 2000;

/** Keep `store` in step with `cloud` until the returned function is called. */
export async function startSync(store: Store, cloud: Cloud): Promise<() => void> {
  if (!store.getState().loaded) {
    await new Promise<void>((resolve) => {
      const off = store.subscribe((s) => s.loaded && (off(), resolve()));
    });
  }
  let stopped = false;
  let pulling = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function push() {
    try {
      setSynced(await cloud.push(store.getState().exportData()));
      if (!stopped) setStatus('saved');
    } catch {
      setDirty(true);
      if (!stopped) setStatus('offline');
    }
  }

  async function reconcile() {
    let row;
    try {
      row = await cloud.pull();
    } catch {
      setStatus('offline');
      return;
    }
    const local = readLocal();
    const action = decide(local, row);
    if (action === 'push') return push();
    if (action === 'pull' && row) {
      // Signing in on a device that already holds another library: keep a copy before replacing it.
      if (local.syncedAt === null && store.getState().books.length > 0) {
        downloadBlob(new Blob([store.getState().exportData()], { type: 'application/json' }), backupFileName(new Date()));
      }
      pulling = true;
      try {
        await store.getState().importData(row.text);
        setSynced(row.updatedAt);
      } finally {
        pulling = false;
      }
    }
    setStatus('saved');
  }

  const offStore = store.subscribe((s, prev) => {
    if (pulling || stopped || !DATA_KEYS.some((k) => (s as unknown as Rec)[k] !== (prev as unknown as Rec)[k])) return;
    setDirty(true);
    setStatus('saving');
    clearTimeout(timer);
    timer = setTimeout(() => void push(), PUSH_DELAY_MS);
  });
  const onOnline = () => void reconcile();
  window.addEventListener('online', onOnline);

  await reconcile();

  return () => {
    stopped = true;
    clearTimeout(timer);
    offStore();
    window.removeEventListener('online', onOnline);
  };
}
