import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MovieDetailEpisodes from './MovieDetailEpisodes';

let mockVisible = false;
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../../paged-list/useSectionInView', () => ({ useSectionInView: () => mockVisible }));
jest.mock('../../paged-list/useVisibleCount', () => ({ useVisibleCount: () => 2 }));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children, onVisibleSlots }) => (
  <div><button type="button" onClick={() => onVisibleSlots(2)}>Scroll right</button>{children}</div>
));

function EpisodeThumb({ episodeNumber, videoSrc, onOpen }) {
  return <button onClick={() => onOpen(videoSrc)}>Episode {episodeNumber}</button>;
}

test('episode windows start when visible, continue on scroll, and reset when language or season changes', async () => {
  const originalFetch = global.fetch;
  mockVisible = false;
  const result = (items, total, nextOffset, hasMore) => ({ ok: true, json: async () => ({
    data: { items, total, nextOffset, hasMore, version: 'episodes' },
  }) });
  global.fetch = jest.fn(async (url) => {
    if (url.includes('lang=ru')) return result([{ episodeNumber: 2, videoSrc: '/r2.mp4' }], 1, 1, false);
    if (url.includes('season=1')) return result([{ episodeNumber: 1, videoSrc: '/u1.mp4' }], 1, 1, false);
    if (url.includes('offset=0')) return result([
      { episodeNumber: 3, videoSrc: '/u3.mp4' }, { episodeNumber: 4, videoSrc: '/u4.mp4' },
    ], 3, 2, true);
    return result([{ episodeNumber: 5, videoSrc: '/u5.mp4' }], 3, 3, false);
  });
  const client = new QueryClient();
  const onOpen = jest.fn();
  const page = (seasonNumber = 2, videoLang = 'uz', total = 3) => (
    <QueryClientProvider client={client}>
      <MovieDetailEpisodes key={`${seasonNumber}:${videoLang}`} movieId={12} seasonNumber={seasonNumber}
        videoLang={videoLang} labelLang="uz" total={total} onOpen={onOpen} EpisodeThumb={EpisodeThumb} />
    </QueryClientProvider>
  );
  const view = render(page());
  try {
    expect(fetch).not.toHaveBeenCalled();
    mockVisible = true;
    view.rerender(page());
    await screen.findByRole('button', { name: 'Episode 4' });
    expect(screen.queryByRole('button', { name: 'Episode 5' })).toBeNull();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/movies/12/episodes?season=2&lang=uz&offset=0&limit=2']);
    fireEvent.click(screen.getByRole('button', { name: 'Scroll right' }));
    await screen.findByRole('button', { name: 'Episode 5' });
    expect(fetch.mock.calls[1][0]).toBe('/api/movies/12/episodes?season=2&lang=uz&offset=2&limit=2&version=episodes');
    fireEvent.click(screen.getByRole('button', { name: 'Episode 5' }));
    expect(onOpen).toHaveBeenCalledWith('/u5.mp4');
    view.rerender(page(2, 'ru', 1));
    await screen.findByRole('button', { name: 'Episode 2' });
    expect(screen.queryByRole('button', { name: 'Episode 5' })).toBeNull();
    view.rerender(page(1, 'uz', 1));
    await screen.findByRole('button', { name: 'Episode 1' });
    expect(fetch.mock.calls[3][0]).toBe('/api/movies/12/episodes?season=1&lang=uz&offset=0&limit=2');
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});
