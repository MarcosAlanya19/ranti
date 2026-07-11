import { useCallback, useSyncExternalStore } from 'react';
import { BREAKPOINTS, minWidth } from '@/shared/constants/breakpoints';

function getServerSnapshot(): boolean {
  return false;
}

// useSyncExternalStore keeps this synced to matchMedia's own change events — no state-sync effect needed.
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const mediaQueryList = window.matchMedia(query);
      mediaQueryList.addEventListener('change', onStoreChange);
      return () => mediaQueryList.removeEventListener('change', onStoreChange);
    },
    [query],
  );
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useIsDesktop(): boolean {
  return useMediaQuery(minWidth(BREAKPOINTS.MD));
}
