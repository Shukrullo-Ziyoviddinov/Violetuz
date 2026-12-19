import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MovieDetailMediaRow from './MovieDetailMediaRow';

let mockVisible = false;
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../../paged-list/useSectionInView', () => ({ useSectionInView: () => mockVisible }));
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 2 }));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots }) => (
  <div><button type="button" onClick={() => onVisibleSlots(2)}>Scroll right</button>{children}</div>
));

test.each(['scenes', 'clips'])('%s fetches only visible cards and passes the selected media version', async (kind) => {
  const originalFetch = global.fetch;
  mockVisible = false;
  const item = (index) => ({ index, src: `/media-${index}` });
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => ({ data: url.includes('offset=0')
      ? { items: [item(0), item(1)], nextOffset: 2, total: 4, hasMore: true, version: 'media' }
      : { items: [item(2), item(3)], nextOffset: 4, total: 4, hasMore: false, version: 'media' } }),
  }));
  const client = new QueryClient();
  const onOpen = jest.fn();
  const page = () => (
    <QueryClientProvider client={client}>
      <MovieDetailMediaRow movieId={12} kind={kind} total={4}
        renderCard={(media, ref, version) => (
          <button key={media.index} ref={ref} onClick={() => onOpen(media, version)}>Media {media.index}</button>
        )} />
    </QueryClientProvider>
  );
  const view = render(page());
  try {
    expect(fetch).not.toHaveBeenCalled();
    mockVisible = true;
    view.rerender(page());
    await screen.findByRole('button', { name: 'Media 1' });
    expect(screen.queryByRole('button', { name: 'Media 2' })).toBeNull();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([`/api/movies/12/media?kind=${kind}&offset=0&limit=2`]);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await screen.findByRole('button', { name: 'Media 3' });
    expect(fetch.mock.calls[1][0]).toBe(`/api/movies/12/media?kind=${kind}&offset=2&limit=2&version=media`);
    fireEvent.click(screen.getByRole('button', { name: 'Media 3' }));
    expect(onOpen).toHaveBeenCalledWith(item(3), 'media');
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});
