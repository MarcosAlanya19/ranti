import { useCallback, useEffect, useRef } from 'react';

const DEFAULT_DELAY_MS = 300;

// Two effects, both required: (1) keeps the ref pointed at the latest
// callback without writing to a ref during render (react-hooks/refs), and
// (2) is cleanup-only — clears any pending timer on unmount.
export function useDebouncedCallback<TArgs extends unknown[]>(
  callback: (...args: TArgs) => void,
  delay: number = DEFAULT_DELAY_MS,
): (...args: TArgs) => void {
  const callbackRef = useRef(callback);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return useCallback(
    (...args: TArgs) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => callbackRef.current(...args), delay);
    },
    [delay],
  );
}
