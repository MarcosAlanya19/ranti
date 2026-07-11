import { useCallback, useState } from 'react';

/**
 * Wraps a client-triggered async mutation (e.g. form submit, button click) with
 * loading and error state, so presentational components don't need their own
 * useState/try-catch bookkeeping for this common pattern.
 *
 * This is NOT meant for lifecycle/bootstrap state (e.g. session restore on
 * mount) — that kind of effect-driven state should keep its own useEffect,
 * as it does not represent a single user-triggered action with a clear
 * start/success/failure boundary.
 *
 * Behavior: `execute` sets `isLoading` to true and clears any previous
 * `error` before calling `fn(...args)`, so a stale failure from an earlier
 * attempt never lingers on screen during a new in-flight call. On success it
 * resolves with the returned value (with `error` already cleared). On failure it
 * normalizes the caught value into an `Error` instance (wrapping non-Error
 * throwables via `new Error(String(caught))`), stores it in `error`, and
 * resolves with `undefined` — it never rethrows, so callers must inspect the
 * returned `error` state rather than try/catch around `execute`. `isLoading`
 * is always reset to false in a `finally` block.
 *
 * @typeParam TArgs - Tuple of the arguments accepted by the wrapped function.
 * @typeParam TResult - The value the wrapped function resolves with on success.
 */
export function useAsyncAction<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const execute = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await fn(...args);
        return result;
      } catch (caught) {
        const normalizedError = caught instanceof Error ? caught : new Error(String(caught));
        setError(normalizedError);
        return undefined;
      } finally {
        setIsLoading(false);
      }
    },
    [fn],
  );

  const reset = useCallback(() => {
    setError(null);
  }, []);

  return { execute, isLoading, error, reset };
}
