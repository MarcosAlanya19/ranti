import { useCallback, useContext } from 'react';
import { UNSAFE_NavigationContext as NavigationContext, useSearchParams } from 'react-router-dom';

interface NavigatorWithLocation {
  location: { search: string };
}

// Reads navigator.location (updated synchronously, unlike the stale useSearchParams
// snapshot) so same-tick updates to different keys compose instead of clobbering;
// replaces history entries and drops the param when set to the default/empty value.
export function useSearchParamState(
  key: string,
  defaultValue: string = '',
): [string, (value: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigator } = useContext(NavigationContext);
  const value = searchParams.get(key) ?? defaultValue;

  const setValue = useCallback(
    (next: string) => {
      const liveSearch = (navigator as unknown as NavigatorWithLocation).location.search;
      const updated = new URLSearchParams(liveSearch);
      if (next === '' || next === defaultValue) {
        updated.delete(key);
      } else {
        updated.set(key, next);
      }
      setSearchParams(updated, { replace: true });
    },
    [key, defaultValue, navigator, setSearchParams],
  );

  return [value, setValue];
}
