import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePagedTrillers } from './usePagedTrillers';

let mockAuth;
jest.mock('../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../store/hooks', () => ({ useAppSelector: (selector) => selector(mockAuth) }));
jest.mock('../store/slices/userSlice', () => ({
  selectAuthReady: (state) => state.ready,
  selectIsLoggedIn: (state) => state.isLoggedIn,
  selectProfile: (state) => ({ id: state.id }),
}));
jest.mock('../utils/localStorage/guestHistory/movieGuestHistory', () => ({
  getWatchHistory: () => [{ m: 9, c: 'koreaDrama', t: 10, r: 0.8 }],
}));
jest.mock('../utils/localStorage/trillerGuestProgress', () => ({
  getGuestTrillerProgress: () => [{ id: 42, r: 0.5 }],
}));

const response = (ids, offset, hasMore) => ({
  ok: true,
  json: async () => ({ data: {
    items: ids.map((id) => ({ id, title: `Video ${id}`, video: 'video', videoImg: 'poster' })),
    nextOffset: offset + ids.length,
    hasMore,
    version: 'ranking-a',
  } }),
});

test.each([true, false])('shares the Home ordering with More for login=%s', async (isLoggedIn) => {
  mockAuth = { ready: true, isLoggedIn, id: isLoggedIn ? 'account-a' : undefined };
  const oldFetch = global.fetch;
  const client = new QueryClient();
  const wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response([42, 3], 0, true))
    .mockResolvedValueOnce(response([19], 2, false));
  try {
    const home = renderHook(({ enabled }) => usePagedTrillers({ enabled, getLimit: () => 2 }), {
      wrapper, initialProps: { enabled: false },
    });
    expect(fetch).not.toHaveBeenCalled();
    home.rerender({ enabled: true });
    await waitFor(() => expect(home.result.current.items.map(({ id }) => id)).toEqual([42, 3]));
    home.unmount();

    const page = renderHook(() => usePagedTrillers({ enabled: true, getLimit: () => 3, preserveOrder: true }), { wrapper });
    expect(page.result.current.items.map(({ id }) => id)).toEqual([42, 3]);
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => { await page.result.current.fetchNextPage(1); });
    await waitFor(() => expect(page.result.current.items.map(({ id }) => id)).toEqual([42, 3, 19]));
    const [url, options] = fetch.mock.calls[1];
    if (isLoggedIn) {
      expect(url).toBe('/api/trillers?offset=2&limit=1&version=ranking-a');
      expect(options.body).toBeUndefined();
    } else {
      expect(url).toBe('/api/trillers/guest');
      expect(JSON.parse(options.body)).toEqual({
        offset: 2, limit: 1, version: 'ranking-a',
        localHistory: [{ m: 9, c: 'koreaDrama', t: 10, r: 0.8 }],
        videoProgress: [{ id: 42, r: 0.5 }],
      });
    }
  } finally {
    client.clear();
    global.fetch = oldFetch;
  }
});
