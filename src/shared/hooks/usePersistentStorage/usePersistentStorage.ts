import { useEffect, useState } from 'react';
import { requestPersistentStorage } from '@/shared/services/storagePersistence';

export function usePersistentStorage(): boolean | undefined {
  const [granted, setGranted] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage().then((result) => {
      if (!cancelled) setGranted(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return granted;
}
