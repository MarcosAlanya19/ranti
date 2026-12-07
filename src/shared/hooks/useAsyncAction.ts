import { useCallback, useState } from 'react';

// A discriminated union, not a nullable/sentinel value: TResult may itself be
// instantiated as `void`, so `undefined` can never reliably mean "failed" —
// it's also what a successful void-returning action resolves to. Making the
// failure case its own variant keeps success and failure distinguishable for
// every TResult, including void.
export type AsyncActionOutcome<TResult> =
  | { ok: true; value: TResult }
  | { ok: false; error: Error };

/** Wraps an async mutation with loading/error state; never rethrows — callers must check `error` (or the returned outcome) after `execute()`. */
export function useAsyncAction<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const execute = useCallback(
    async (...args: TArgs): Promise<AsyncActionOutcome<TResult>> => {
      setIsLoading(true);
      setError(null);
      try {
        const value = await fn(...args);
        return { ok: true, value };
      } catch (caught) {
        const normalizedError = caught instanceof Error ? caught : new Error(String(caught));
        setError(normalizedError);
        return { ok: false, error: normalizedError };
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
