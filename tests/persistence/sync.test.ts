import type { Cloud, CloudRow } from '../../src/persistence/cloud';
import { db } from '../../src/persistence/db';
import { forgetSync, startSync, useSyncStatus } from '../../src/persistence/sync';
import { createOpening } from '../../src/domain/openings';
import { createDataStore } from '../../src/store/dataStore';

function fakeCloud(row: CloudRow | null = null) {
  const pushed: string[] = [];
  let failing = false;
  let clock = 1000;
  const cloud: Cloud = {
    pull: async () => row,
    push: async (text) => {
      if (failing) throw new Error('offline');
      pushed.push(text);
      row = { text, updatedAt: ++clock };
      return clock;
    },
  };
  return { cloud, pushed, fail: (v: boolean) => (failing = v) };
}

async function loadedStore() {
  const s = createDataStore();
  await s.getState().hydrate();
  return s;
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  forgetSync();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => vi.useRealTimers());

test('an empty cloud gets the local library', async () => {
  const s = await loadedStore();
  await s.getState().addSeries({ series: 'Lokal', type: 'buku', from: 1, to: 2 });
  const { cloud, pushed } = fakeCloud();
  const stop = await startSync(s, cloud);
  expect(JSON.parse(pushed[0]).books).toHaveLength(2);
  expect(useSyncStatus.getState().status).toBe('saved');
  stop();
});

test('a device that never synced takes the cloud library and does not push it back', async () => {
  const other = await loadedStore();
  await other.getState().addSeries({ series: 'Cloud', type: 'komik', from: 1, to: 3 });
  const text = other.getState().exportData();
  await db.delete();
  await db.open();
  const s = await loadedStore();
  const { cloud, pushed } = fakeCloud({ text, updatedAt: 500 });
  const stop = await startSync(s, cloud);
  expect(s.getState().books).toHaveLength(3);
  await vi.advanceTimersByTimeAsync(3000);
  expect(pushed).toHaveLength(0);
  stop();
});

test('a change is pushed 2 seconds later, once', async () => {
  const s = await loadedStore();
  const { cloud, pushed } = fakeCloud();
  const stop = await startSync(s, cloud);
  await s.getState().addSeries({ series: 'Baru', type: 'buku', from: 1, to: 1 });
  await s.getState().addSeries({ series: 'Lagi', type: 'buku', from: 1, to: 1 });
  expect(useSyncStatus.getState().status).toBe('saving');
  await vi.advanceTimersByTimeAsync(1900);
  expect(pushed).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(pushed).toHaveLength(2);
  expect(JSON.parse(pushed[1]).books).toHaveLength(2);
  stop();
});

test('a failed push waits for the browser to come back online', async () => {
  const s = await loadedStore();
  const { cloud, pushed, fail } = fakeCloud();
  const stop = await startSync(s, cloud);
  fail(true);
  await s.getState().addSeries({ series: 'Offline', type: 'buku', from: 1, to: 1 });
  await vi.advanceTimersByTimeAsync(2000);
  expect(useSyncStatus.getState().status).toBe('offline');
  fail(false);
  window.dispatchEvent(new Event('online'));
  await vi.waitFor(() => expect(useSyncStatus.getState().status).toBe('saved'));
  expect(JSON.parse(pushed.at(-1)!).books).toHaveLength(1);
  stop();
});

test('stopping drops a pending push', async () => {
  const s = await loadedStore();
  const { cloud, pushed } = fakeCloud();
  const stop = await startSync(s, cloud);
  await s.getState().addSeries({ series: 'Batal', type: 'buku', from: 1, to: 1 });
  stop();
  await vi.advanceTimersByTimeAsync(3000);
  expect(pushed).toHaveLength(1);
});

test('a furniture change is pushed 2 seconds later, once', async () => {
  const s = await loadedStore();
  const { cloud, pushed } = fakeCloud();
  const stop = await startSync(s, cloud);
  await s.getState().addFurniture('meja');
  expect(useSyncStatus.getState().status).toBe('saving');
  await vi.advanceTimersByTimeAsync(1900);
  expect(pushed).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(pushed).toHaveLength(2);
  expect(JSON.parse(pushed[1]).furniture).toHaveLength(1);
  stop();
});

test('an openings change is pushed 2 seconds later', async () => {
  const s = await loadedStore();
  const { cloud, pushed } = fakeCloud();
  const stop = await startSync(s, cloud);
  const o = createOpening('pintu');
  s.setState({ openings: [o] });
  expect(useSyncStatus.getState().status).toBe('saving');
  await vi.advanceTimersByTimeAsync(2100);
  expect(pushed).toHaveLength(2);
  expect(JSON.parse(pushed[1]).openings.map((x: { id: string }) => x.id)).toEqual([o.id]);
  stop();
});
