import React from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ArtistDetail from './ArtistDetail';

jest.mock('react-router-dom', () => ({
  useParams: () => ({ id: '1' }),
  useNavigate: () => jest.fn(),
}), { virtual: true });

jest.mock('../context/MusicPlayerContext', () => ({
  useMusicPlayer: () => ({
    loadAndPlayTrack: jest.fn(),
    togglePlay: jest.fn(),
    currentMusic: null,
    isPlaying: false,
  }),
}));

jest.mock('../context/MusicApiContext', () => ({
  useMusicApi: () => ({
    getArtistById: () => null,
  }),
}));

jest.mock('../context/WishlistContext', () => ({
  useWishlist: () => ({
    toggleWishlist: jest.fn(),
    isInWishlist: () => false,
  }),
}));

jest.mock('../context/ContentLanguageContext', () => ({
  useContentLanguage: () => ({ contentLang: 'uz' }),
}));

jest.mock('../Music/FollowingButton/FollowingButton', () => () => null);

test('ArtistDetail renders loading state without crashing', () => {
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const originalFetch = global.fetch;
  global.fetch = jest.fn(() => new Promise(() => {}));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  try {
    const view = render(
      <QueryClientProvider client={client}>
        <ArtistDetail />
      </QueryClientProvider>
    );
    expect(view.container.querySelector('.artist-detail')).toBeTruthy();
    expect(view.container.querySelector('.artist-detail-bio-gallery')).toBeNull();
    expect(view.container.querySelector('.artist-detail-bio-section')).toBeNull();
    expect(view.container.querySelector('.artist-detail-gallery-section')).toBeNull();
    expect(view.container.querySelector('.artist-music-story-item')).toBeNull();
    expect(view.container.querySelector('.artist-detail-description')).toBeNull();
    expect(view.container.querySelector('.artist-detail-info')).toBeNull();
  } finally {
    client.clear();
    global.fetch = originalFetch;
  }
});
