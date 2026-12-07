// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAsyncAction } from '../useAsyncAction';

describe('useAsyncAction', () => {
  it('tracks isLoading and resolves with an ok outcome carrying the value on success', async () => {
    let resolveFn!: (value: string) => void;
    const fn = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFn = resolve;
        }),
    );

    const { result } = renderHook(() => useAsyncAction(fn));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();

    let executePromise!: ReturnType<typeof result.current.execute>;
    act(() => {
      executePromise = result.current.execute();
    });

    expect(result.current.isLoading).toBe(true);

    let outcome!: Awaited<typeof executePromise>;
    await act(async () => {
      resolveFn('ok');
      outcome = await executePromise;
    });

    expect(outcome).toEqual({ ok: true, value: 'ok' });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('normalizes a rejection into an Error, resolves to a failed outcome, does not rethrow, and resets isLoading', async () => {
    const fn = vi.fn(() => Promise.reject('boom'));

    const { result } = renderHook(() => useAsyncAction(fn));

    await act(async () => {
      const outcome = await result.current.execute();
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) {
        expect(outcome.error).toBeInstanceOf(Error);
        expect(outcome.error.message).toBe('boom');
      }
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe('boom');
  });

  it('reset clears the error state', async () => {
    const fn = vi.fn(() => Promise.reject(new Error('failed')));

    const { result } = renderHook(() => useAsyncAction(fn));

    await act(async () => {
      await result.current.execute();
    });

    expect(result.current.error).toBeInstanceOf(Error);

    act(() => {
      result.current.reset();
    });

    expect(result.current.error).toBeNull();
  });

  it('clears a previous error as soon as a new attempt starts', async () => {
    let resolveSecond!: (value: string) => void;
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('first attempt failed'))
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const { result } = renderHook(() => useAsyncAction(fn));

    await act(async () => {
      await result.current.execute();
    });
    expect(result.current.error).toBeInstanceOf(Error);

    let secondPromise!: ReturnType<typeof result.current.execute>;
    act(() => {
      secondPromise = result.current.execute();
    });

    // The stale error from the first attempt must be gone immediately,
    // while the second attempt is still in flight.
    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();

    await act(async () => {
      resolveSecond('ok');
      await secondPromise;
    });
    expect(result.current.error).toBeNull();
  });

  // Regression coverage for the bug this contract replaced: a void-returning
  // action resolves to `undefined` on success just as much as on failure, so
  // only a real (non-mocked) void-returning `fn` can prove success and
  // failure stay distinguishable — a mock returning any other value would
  // hide the exact collision this hook exists to prevent.
  describe('with a void-returning action', () => {
    it('resolves to { ok: true } on success', async () => {
      const fn = vi.fn(async (): Promise<void> => {
        // does nothing — a real void-returning mutation
      });

      const { result } = renderHook(() => useAsyncAction(fn));

      let outcome!: Awaited<ReturnType<typeof result.current.execute>>;
      await act(async () => {
        outcome = await result.current.execute();
      });

      expect(outcome).toEqual({ ok: true, value: undefined });
    });

    it('resolves to { ok: false } with the error on failure', async () => {
      const fn = vi.fn(async (): Promise<void> => {
        throw new Error('mutation failed');
      });

      const { result } = renderHook(() => useAsyncAction(fn));

      let outcome!: Awaited<ReturnType<typeof result.current.execute>>;
      await act(async () => {
        outcome = await result.current.execute();
      });

      expect(outcome.ok).toBe(false);
      if (!outcome.ok) {
        expect(outcome.error).toBeInstanceOf(Error);
        expect(outcome.error.message).toBe('mutation failed');
      }
    });
  });
});
