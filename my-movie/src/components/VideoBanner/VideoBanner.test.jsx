import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import VideoBanner from './VideoBanner';

const mockNavigate = jest.fn();
let mockBanners = [];
let mockBannersLoading = false;
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock('../../context/ContentLanguageContext', () => ({ useContentLanguage: () => ({ contentLang: 'uz' }) }));
jest.mock('../../context/MoviesApiContext', () => ({ useMoviesApi: () => ({
  allMovies: [], getVideoBannersByType: (type) => mockBanners.filter((item) => item.type === type),
  videoBannersLoading: mockBannersLoading, moviesLoading: false,
}) }));
jest.mock('../../hooks/useHomeMovieCards', () => ({ useHomeMovieCards: () => ({ movies: [], loading: false }) }));
jest.mock('../../paged-list/useSectionInView', () => ({ useSectionInView: () => false }));
jest.mock('../../utils/useImageReady', () => ({
  useImageReady: () => ({ showSkeleton: true, imgRef: null, onLoad: jest.fn(), onError: jest.fn() }),
  useImagesReadyMap: () => ({ readyMap: {}, markReady: jest.fn() }),
}));
jest.mock('../HorizontalScroll/HorizontalScroll', () => ({ children }) => <div>{children}</div>);

beforeEach(() => {
  mockNavigate.mockClear();
  mockBanners = [];
  mockBannersLoading = false;
  global.IntersectionObserver = class { observe() {} disconnect() {} };
});

test.each([
  ['movie', 12, '/movie/12'],
  ['music', 7, '/music/video/7'],
])('%s banner opens before its video is ready', (type, refId, path) => {
  mockBanners = [{ id: 1, type, refId, video: '/preview.mp4' }];
  const { container } = render(<VideoBanner typeFilter={type} />);
  const card = container.querySelector('.video-banner-card--loading');
  expect(card).not.toBeNull();
  fireEvent.click(card);
  expect(mockNavigate).toHaveBeenCalledWith(path);
  fireEvent.click(card.querySelector('.video-banner-video-skeleton'));
  fireEvent.keyDown(card, { key: 'Enter' });
  fireEvent.keyDown(card, { key: ' ' });
  expect(mockNavigate).toHaveBeenCalledTimes(4);
});

test('a banner placeholder cannot open a page', () => {
  mockBannersLoading = true;
  const { container } = render(<VideoBanner typeFilter="music" />);
  fireEvent.click(container.querySelector('.video-banner-card--skeleton'));
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('mute button does not open the banner with mouse or keyboard', () => {
  mockBanners = [{ id: 1, type: 'music', refId: 7, video: '/preview.mp4' }];
  const { container, getByRole } = render(<VideoBanner typeFilter="music" />);
  fireEvent.error(container.querySelector('video'));
  const mute = getByRole('button', { name: 'Ovozni yoqish' });
  fireEvent.click(mute);
  fireEvent.keyDown(mute, { key: 'Enter' });
  expect(mockNavigate).not.toHaveBeenCalled();
});
