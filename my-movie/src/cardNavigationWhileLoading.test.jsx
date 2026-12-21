import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Movies from './components/Movies/Movies';
import MusicCards from './Music/MusicCards/MusicCards';
jest.mock('./api/prefetchMovieDetail', () => ({ prefetchMovieDetail: jest.fn() }));

const renderMovie = (props) => {
  const queryClient = new QueryClient();
  return render(<QueryClientProvider client={queryClient}><Movies {...props} /></QueryClientProvider>);
};

const mockNavigate = jest.fn();
const mockWishlist = jest.fn();
let mockImageLoading = true;
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_, fallback) => fallback || 'Title' }) }));
jest.mock('./context/ContentLanguageContext', () => ({ useContentLanguage: () => ({ contentLang: 'uz' }) }));
jest.mock('./context/WishlistContext', () => ({ useWishlist: () => ({ isInWishlist: () => false, toggleWishlist: mockWishlist }) }));
jest.mock('./context/MoviesApiContext', () => ({ useMoviesApi: () => ({ allMovies: [], moviesLoading: true }) }));
jest.mock('./context/MusicApiContext', () => ({ useMusicApi: () => ({
  getSectionItems: () => [], getArtistById: () => null,
  musicLoading: true, albumsLoading: false, sectionsLoading: true, pageContentLoading: true,
}) }));
jest.mock('./utils/useImageReady', () => ({ useImageReady: () => ({
  showSkeleton: mockImageLoading, imgRef: null, onLoad: jest.fn(), onError: jest.fn(), failed: false,
}) }));
jest.mock('./components/HorizontalScroll/HorizontalScroll', () => ({ children }) => <div>{children}</div>);
jest.mock('./components/ShowMoreButton/ShowMoreButton', () => ({
  __esModule: true, default: () => null, DEFAULT_LIMIT: 10,
  getDisplayItems: (items, limit) => limit == null ? items : items.slice(0, limit),
  shouldShowMore: () => false,
}));
jest.mock('./components/cartochkaHoverModal', () => ({ children }) => <div>{children}</div>);
jest.mock('./Music/MusicButtonMore/MusicButtonMore', () => () => null);

beforeEach(() => { mockNavigate.mockClear(); mockWishlist.mockClear(); mockImageLoading = true; });

test('movie data card opens while section and poster are loading; empty placeholder does not', () => {
  const movie = { id: 11, title: { uz: 'Film' }, homeImg: { uz: '/poster.jpg' } };
  const view = renderMovie({ filteredMovies: [movie], isLoading: true });
  fireEvent.click(view.container.querySelector('.movies-item'));
  expect(mockNavigate).toHaveBeenCalledWith('/movie/11');

  view.rerender(<QueryClientProvider client={new QueryClient()}><Movies filteredMovies={[]} isLoading /></QueryClientProvider>);
  fireEvent.click(view.container.querySelector('.movies-item--skeleton'));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test('music data card opens while section and cover are loading; empty placeholder does not', () => {
  const section = { id: 'trend', titleKey: 'trend', initialCount: 2 };
  const item = { id: 23, title: 'Track', img: '/cover.jpg' };
  const view = render(<MusicCards section={section} items={[item]} isLoading />);
  fireEvent.click(view.container.querySelector('.music-cards-item'));
  expect(mockNavigate).toHaveBeenCalledWith('/music/23?section=trend', { replace: false });

  view.rerender(<MusicCards section={section} items={[]} isLoading />);
  fireEvent.click(view.container.querySelector('.music-cards-item--skeleton'));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test('wishlist buttons keep their action without opening a page while the section is loading', () => {
  mockImageLoading = false;
  const movie = { id: 11, title: { uz: 'Film' }, homeImg: { uz: '/poster.jpg' } };
  const music = { id: 23, title: 'Track', img: '/cover.jpg' };
  const movieView = renderMovie({ filteredMovies: [movie], isLoading: true });
  const musicView = render(<MusicCards section={{ id: 'trend', titleKey: 'trend', initialCount: 2 }} items={[music]} isLoading />);

  fireEvent.click(movieView.container.querySelector('.movies-item-wishlist-btn'));
  fireEvent.click(musicView.container.querySelector('.music-cards-item-wishlist-btn'));
  expect(mockWishlist).toHaveBeenCalledWith(11, 'movie');
  expect(mockWishlist).toHaveBeenCalledWith(23, 'music');
  expect(mockNavigate).not.toHaveBeenCalled();
});
