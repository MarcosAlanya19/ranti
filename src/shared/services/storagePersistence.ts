// Memoized: main.tsx's boot-time call and usePersistentStorage's read both
// resolve the same in-flight request instead of asking the browser twice.
let pendingRequest: Promise<boolean> | undefined;

export function requestPersistentStorage(): Promise<boolean> {
  if (!pendingRequest) {
    pendingRequest = resolvePersistence();
  }
  return pendingRequest;
}

async function resolvePersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;

  let granted: boolean;
  try {
    granted = await navigator.storage.persist();
  } catch {
    granted = false;
  }

  // Not fatal, but risky: unsynced sales queued in local SQLite (the offline
  // upload queue) could be evicted under disk pressure — see docs/DEPLOY.md.
  if (!granted) {
    console.warn(
      'Persistent storage was not granted — locally queued offline data may be evicted under storage pressure.',
    );
  }
  return granted;
}
