// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAsyncAction } from '../useAsyncAction';

describe('useAsyncAction', () => {
  it('tracks isLoading and resolves with the value on success', async () => {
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

    let executePromise!: Promise<string | undefined>;
    act(() => {
      executePromise = result.current.execute();
    });

    expect(result.current.isLoading).toBe(true);

    let resolvedValue: string | undefined;
    await act(async () => {
      resolveFn('ok');
      resolvedValue = await executePromise;
    });

    expect(resolvedValue).toBe('ok');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('normalizes a rejection into an Error, does not rethrow, and resets isLoading', async () => {
    const fn = vi.fn(() => Promise.reject('boom'));

    const { result } = renderHook(() => useAsyncAction(fn));

    await act(async () => {
      await expect(result.current.execute()).resolves.toBeUndefined();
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

    let secondPromise!: Promise<string | undefined>;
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
});
