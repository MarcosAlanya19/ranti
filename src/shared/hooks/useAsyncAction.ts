import { useCallback, useState } from 'react';

/** Wraps an async mutation with loading/error state; never rethrows — callers must check `error` after `execute()`. */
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
