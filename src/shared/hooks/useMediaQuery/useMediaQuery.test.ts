// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIsDesktop, useMediaQuery } from './useMediaQuery';

interface MockMediaQueryList {
  matches: boolean;
  media: string;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
}

function createMockMediaQueryList(query: string, matches: boolean): MockMediaQueryList {
  return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() };
}

describe('useMediaQuery', () => {
  let mediaQueryList: MockMediaQueryList;

  beforeEach(() => {
    mediaQueryList = createMockMediaQueryList('(min-width: 768px)', false);
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation(() => mediaQueryList),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the initial match state', () => {
    mediaQueryList.matches = true;

    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'));

    expect(result.current).toBe(true);
  });

  it('subscribes to the matchMedia change event on mount', () => {
    renderHook(() => useMediaQuery('(min-width: 768px)'));

    expect(mediaQueryList.addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('updates when the media query change event fires', () => {
    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'));
    expect(result.current).toBe(false);

    const onChange = mediaQueryList.addEventListener.mock.calls[0][1] as () => void;
    act(() => {
      mediaQueryList.matches = true;
      onChange();
    });

    expect(result.current).toBe(true);
  });

  it('unsubscribes the change listener on unmount', () => {
    const { unmount } = renderHook(() => useMediaQuery('(min-width: 768px)'));

    unmount();

    expect(mediaQueryList.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('useIsDesktop queries the MD breakpoint min-width', () => {
    renderHook(() => useIsDesktop());

    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 768px)');
  });
});
