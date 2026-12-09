import { decide } from '../../src/persistence/sync';

test('cloud empty: push the local library', () => {
  expect(decide({ dirty: false, syncedAt: null }, null)).toBe('push');
});

test('local changes not yet uploaded: push, the last save wins', () => {
  expect(decide({ dirty: true, syncedAt: 100 }, { updatedAt: 200 })).toBe('push');
});

test('never synced on this device: pull the cloud library', () => {
  expect(decide({ dirty: false, syncedAt: null }, { updatedAt: 200 })).toBe('pull');
});

test('cloud written elsewhere since the last sync: pull', () => {
  expect(decide({ dirty: false, syncedAt: 100 }, { updatedAt: 200 })).toBe('pull');
});

test('already in step: nothing to do', () => {
  expect(decide({ dirty: false, syncedAt: 200 }, { updatedAt: 200 })).toBe('none');
});
