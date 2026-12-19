import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeResourcesContext } from '../../context/HomeResourcesContext';
import { MoviesApiProvider } from '../../context/MoviesApiContext';
import MovieDetail from './MovieDetail';

let mockMovieId = '12';
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useParams: () => ({ id: mockMovieId }),
  useNavigate: () => mockNavigate,
}), { virtual: true });
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key, i18n: { language: 'uz' } }) }));
jest.mock('../../api/apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isLoggedIn: false }) }));
jest.mock('../../context/ActorsApiContext', () => ({ useActorsApi: () => ({ allActors: [] }) }));
jest.mock('../../context/MusicApiContext', () => ({ useMusicApi: () => ({ getArtistById: () => null }) }));
jest.mock('../../context/ContentLanguageContext', () => ({ useContentLanguage: () => ({ contentLang: 'uz' }) }));
jest.mock('../../context/WishlistContext', () => ({ useWishlist: () => ({ isInWishlist: () => false }) }));
jest.mock('../../MiniVideo/MiniVideoPlaybackContext', () => ({ useMiniVideoDetailPage: () => {} }));
jest.mock('./WatchModal', () => ({ movie }) => <div data-testid="player">{movie.title.uz}</div>);
jest.mock('./SimilarMovies', () => ({ currentMovie }) => (
  <div data-testid={currentMovie ? 'similar' : 'similar-placeholder'} />
));
jest.mock('./MovieDetailForYou', () => ({ movieId }) => (
  <div data-testid={movieId == null ? 'recommendations-placeholder' : 'recommendations'} />
));
jest.mock('./MovieComments', () => () => null);
jest.mock('./MovieDetailMoreModal', () => () => null);
jest.mock('./MovieDetailActionsModal', () => () => null);
jest.mock('./MovieSoundtracks', () => () => null);
jest.mock('./MovieSoundtrackClips', () => () => null);
jest.mock('../Chanel/ChanelDetailProfile', () => () => null);
jest.mock('./MovieDetailMediaRow', () => ({ kind, renderCard }) => (
  <div data-testid={kind}>{renderCard({ index: 1, src: `/${kind}-1`, title: { uz: 'Second' } }, undefined, 'media-version', 3)}</div>
));
jest.mock('../ImgModal/ImgModal', () => ({ isOpen, images, currentIndex, onIndexChange, onClose }) => isOpen ? (
  <div>
    <span data-testid="selected-image">{images[currentIndex]}</span>
    <span data-testid="image-gallery-count">{images.length}</span>
    <button onClick={() => onIndexChange(currentIndex + 1)}>Next image</button>
    <button onClick={onClose}>Close images</button>
  </div>
) : null);
jest.mock('../VideoModal/VideoModal', () => ({ isOpen, src, relatedVideos, onSelectVideo, onClose }) => isOpen ? (
  <div>
    <span data-testid="selected-clip">{src}</span>
    {relatedVideos.map((item) => <button key={item.id} onClick={() => onSelectVideo(item)}>Video {item.id}</button>)}
    <button onClick={onClose}>Close videos</button>
  </div>
) : null);
jest.mock('../ShareButton/ShareButton', () => () => null);
jest.mock('../../Music/LikeButton/LikeButton', () => () => null);
jest.mock('../Repost/Repost', () => () => null);
jest.mock('../ViewCount/ViewCount', () => () => null);

test('opens the selected movie without downloading the catalog and activates similar movies on scroll', async () => {
  const originalFetch = global.fetch;
  const originalObserver = global.IntersectionObserver;
  const observed = new Map();
  global.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(node) { this.node = node; observed.set(node, this.callback); }
    disconnect() { observed.delete(this.node); }
  };
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => ({
      data: { id: Number(url.split('?')[0].split('/').pop()), title: { uz: url }, categoryName: 'movies', homeImg: { uz: '/poster.jpg' } },
    }),
  }));
  const client = new QueryClient();
  const resources = { movieDetail: true, onDemand: true, keys: [], request: jest.fn() };
  const page = () => (
    <QueryClientProvider client={client}>
      <HomeResourcesContext.Provider value={resources}>
        <MoviesApiProvider><MovieDetail /></MoviesApiProvider>
      </HomeResourcesContext.Provider>
    </QueryClientProvider>
  );
  const view = render(page());
  try {
    await waitFor(() => expect(screen.getByTestId('player').textContent).toBe('/api/movies/12?view=detail'));
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/movies/12?view=detail']);
    expect(screen.queryByTestId('similar')).toBeNull();
    expect(screen.queryByTestId('recommendations')).toBeNull();
    const recommendationsPlaceholder = screen.getByTestId('recommendations-placeholder');
    const recommendationsObserver = [...observed].find(([node]) => node.contains(recommendationsPlaceholder));
    expect(recommendationsObserver[0].classList.contains('movie-detail-for-you-region')).toBe(true);
    act(() => recommendationsObserver[1]([{ isIntersecting: true }]));
    expect(screen.getByTestId('recommendations')).toBeTruthy();
    expect(screen.queryByTestId('similar')).toBeNull();
    const placeholder = screen.getByTestId('similar-placeholder');
    const observer = [...observed].find(([node]) => node.contains(placeholder));
    act(() => observer[1]([{ isIntersecting: true }]));
    expect(screen.getByTestId('similar')).toBeTruthy();

    mockMovieId = '24';
    view.rerender(page());
    expect(screen.queryByText('/api/movies/12?view=detail')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('player').textContent).toBe('/api/movies/24?view=detail'));
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/movies/12?view=detail', '/api/movies/24?view=detail']);
    expect(screen.queryByTestId('similar')).toBeNull();
    expect(screen.queryByTestId('recommendations')).toBeNull();
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
    global.IntersectionObserver = originalObserver;
  }
});

test('opens the selected scene or clip immediately and loads the gallery only when its modal opens', async () => {
  const originalFetch = global.fetch;
  const originalObserver = global.IntersectionObserver;
  mockMovieId = '12';
  global.IntersectionObserver = class { observe() {} disconnect() {} };
  global.fetch = jest.fn(async (url) => {
    if (url.includes('kind=scenes') && url.includes('version=')) {
      return { ok: false, status: 409 };
    }
    return { ok: true, json: async () => {
      if (url.includes('/media?')) {
        const kind = new URL(url, 'http://local').searchParams.get('kind');
        const order = kind === 'scenes' ? [1, 2, 0] : [0, 1, 2];
        return { data: {
          items: order.map((source, index) => ({ index, src: `/${kind}-${source}`, title: { uz: `Video ${source}` } })),
          nextOffset: 3, total: 3, hasMore: false, version: kind === 'scenes' ? 'new-media-version' : 'media-version',
        } };
      }
      return { data: { id: 12, title: { uz: 'Movie' }, categoryName: 'movies', mediaCounts: { scenes: 1, clips: 3 } } };
    } };
  });
  const client = new QueryClient();
  const resources = { movieDetail: true, onDemand: true, keys: [], request: jest.fn() };
  const view = render(
    <QueryClientProvider client={client}>
      <HomeResourcesContext.Provider value={resources}>
        <MoviesApiProvider><MovieDetail /></MoviesApiProvider>
      </HomeResourcesContext.Provider>
    </QueryClientProvider>
  );
  try {
    await screen.findByTestId('scenes');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/movies/12?view=detail']);
    fireEvent.click(within(screen.getByTestId('scenes')).getByRole('button'));
    expect(screen.getByTestId('selected-image').textContent).toBe('/scenes-1');
    await waitFor(() => expect(fetch.mock.calls[1][0]).toBe('/api/movies/12/media?kind=scenes&view=gallery&version=media-version'));
    await waitFor(() => expect(screen.getByTestId('image-gallery-count').textContent).toBe('3'));
    expect(fetch.mock.calls[2][0]).toBe('/api/movies/12/media?kind=scenes&view=gallery');
    expect(screen.getByTestId('selected-image').textContent).toBe('/scenes-1');
    fireEvent.click(screen.getByRole('button', { name: 'Next image' }));
    expect(screen.getByTestId('selected-image').textContent).toBe('/scenes-2');
    fireEvent.click(screen.getByRole('button', { name: 'Close images' }));
    fireEvent.click(within(screen.getByTestId('clips')).getByRole('button'));
    expect(screen.getByTestId('selected-clip').textContent).toBe('/clips-1');
    await screen.findByRole('button', { name: 'Video 2' });
    expect(fetch.mock.calls[3][0]).toBe('/api/movies/12/media?kind=clips&view=gallery&version=media-version');
    fireEvent.click(screen.getByRole('button', { name: 'Video 2' }));
    expect(screen.getByTestId('selected-clip').textContent).toBe('/clips-2');
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
    global.IntersectionObserver = originalObserver;
  }
});
