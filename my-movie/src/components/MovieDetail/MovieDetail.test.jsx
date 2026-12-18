import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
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
jest.mock('../ImgModal/ImgModal', () => () => null);
jest.mock('../VideoModal/VideoModal', () => () => null);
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
