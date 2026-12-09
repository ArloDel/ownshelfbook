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
