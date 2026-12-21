import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Navbar from './components/Navbar/Navbar';
import NavbarMobile from './components/Navbar/NavbarMobile';
import Sidebar from './components/Sidebar/Sidebar';
import { SidebarProvider } from './components/Sidebar/SidebarContext';
import Home from './pages/Home';
import { catalogRoutePolicy } from './context/catalogRoutePolicy';
import { TrailerFeedProvider } from './trailer-home-feed/TrailerFeedContext';
import PullToRefresh from './components/PullToRefresh/PullToRefresh';
import AuthModalHost from './components/AuthModal/AuthModalHost';
import AuthSessionBootstrap from './components/AuthSessionBootstrap';
import PresenceBootstrap from './components/PresenceBootstrap';
import GroupLiveBootstrap from './components/GroupLiveBootstrap';
import WishlistBootstrap from './components/WishlistBootstrap';
import FollowingBootstrap from './components/FollowingBootstrap';
import RepostsBootstrap from './components/RepostsBootstrap';
import ReactionsBootstrap from './components/ReactionsBootstrap';
import { ViewedMoviesProvider } from './context/ViewedMoviesContext';
import { ContentLanguageProvider } from './context/ContentLanguageContext';
import { MusicPlayerProvider } from './context/MusicPlayerContext';
import { MiniVideoPlaybackProvider } from './MiniVideo/MiniVideoPlaybackContext';
import { LoadingProvider } from './context/LoadingContext';
import { MoviesApiProvider } from './context/MoviesApiContext';
import { ActorsApiProvider } from './context/ActorsApiContext';
import { MusicApiProvider } from './context/MusicApiContext';
import { HomeResourcesContext } from './context/HomeResourcesContext';
import RouteLoadBoundary from './components/RouteLoadBoundary';
import { menuImports } from './menuImports';
import { store, persistor } from './store/store';
import './App.css';

const routeImports = {
  movieDetail: () => import('./components/MovieDetail/MovieDetail'),
  recommended: () => import('./pages/RecommendedPage'),
  actors: () => import('./pages/ActorsPage'),
  similarMovies: () => import('./pages/SimilarMoviesPage'),
  trailer: () => import('./pages/TrailerPage'),
  triller: () => import('./pages/TrillerPage'),
  trailerRecommended: () => import('./trailer-home-feed/TrailerRecommendedPage'),
  trillerRecommended: () => import('./components/Triller/TrillerRecommendedPage'),
  chanel: () => import('./pages/ChanelPage'),
  music: () => import('./pageMusic/MusicPage'),
  wishlist: () => import('./pages/WishlistPage'),
  publicProfile: () => import('./pages/PublicProfilePage'),
};

const PREFETCH_ROUTE_QUEUE = [
  routeImports.movieDetail,
  routeImports.recommended,
  routeImports.actors,
  routeImports.similarMovies,
  routeImports.trailer,
  routeImports.triller,
  routeImports.chanel,
  menuImports.feed,
  menuImports.shorts,
  menuImports.profile,
  routeImports.music,
];

const FeedPage = lazy(menuImports.feed);
const MovieDetail = lazy(routeImports.movieDetail);
const ActorsPage = lazy(routeImports.actors);
const MusicPage = lazy(routeImports.music);
const RecommendedPage = lazy(routeImports.recommended);
const SimilarMoviesPage = lazy(routeImports.similarMovies);
const TrailerRecommendedPage = lazy(routeImports.trailerRecommended);
const TrillerRecommendedPage = lazy(routeImports.trillerRecommended);
const WishlistPage = lazy(routeImports.wishlist);
const ProfilePage = lazy(menuImports.profile);
const PublicProfilePage = lazy(routeImports.publicProfile);
const ShortsPage = lazy(menuImports.shorts);
const MusicShortsPage = lazy(() => import('./pageMusic/MusicShortsPage'));
const MusicDetail = lazy(() => import('./pageMusic/MusicDetail'));
const VideoPage = lazy(() => import('./pageMusic/VideoPage'));
const MusicAlbumDetail = lazy(() => import('./pageMusic/MusicAlbumDetail'));
const MusicMorePage = lazy(() => import('./pageMusic/MusicMorePage'));
const ArtistDetail = lazy(() => import('./pageMusic/ArtistDetail'));
const ChanelPage = lazy(routeImports.chanel);
const LikeHistoryPage = lazy(() => import('./pages/LikeHistoryPage'));
const MessagePage = lazy(menuImports.messages);
const ChatsPage = lazy(() => import('./pages/ChatsPage'));
const GroupChatsPage = lazy(() => import('./pages/GroupChatsPage'));
const GroupInvitePage = lazy(() => import('./pages/GroupInvitePage'));
const RatingPage = lazy(() => import('./pages/RatingPage'));
const TrailerPage = lazy(routeImports.trailer);
const TrillerPage = lazy(routeImports.triller);
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Avoid focus storms: ~24 catalog queries were refetching in parallel and
      // hitting Render's 429 (shown in the browser as a CORS error).
      refetchOnWindowFocus: false,
      staleTime: 5 * 60_000,
      gcTime: 30 * 60_000,
      retry: 1,
    },
  },
});

function MusicDetailWithKey() {
  return <MusicDetail />;
}

function AppShell() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');

  useEffect(() => {
    if (isAdmin) return undefined;
    let cancelled = false;
    let timerId = null;
    let idleId = null;

    const scheduleIdle = (fn) => {
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(fn, { timeout: 2500 });
      } else {
        timerId = window.setTimeout(fn, 250);
      }
    };

    const runQueue = async () => {
      const primary = PREFETCH_ROUTE_QUEUE.slice(0, 4);
      const secondary = PREFETCH_ROUTE_QUEUE.slice(4);
      await Promise.allSettled(primary.map((loadChunk) => loadChunk()));
      if (cancelled) return;
      for (const loadChunk of secondary) {
        if (cancelled) return;
        try {
          await loadChunk();
        } catch {
          // Navigation will retry via React.lazy if a prefetch fails.
        }
      }
    };

    const startTimer = window.setTimeout(() => {
      if (!cancelled) scheduleIdle(runQueue);
    }, 600);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (timerId != null) window.clearTimeout(timerId);
      if (idleId != null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [isAdmin]);

  if (isAdmin) {
    return (
      <>
        <RouteLoadBoundary key={pathname} pathname={pathname}>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/admin/*" element={<AdminPage />} />
            </Routes>
          </Suspense>
        </RouteLoadBoundary>
        <AuthModalHost />
      </>
    );
  }

  return (
    <PullToRefresh>
      <SidebarProvider>
      <div className="App">
        <Navbar />
        <Sidebar />
        <main className="App-main">
          <RouteLoadBoundary key={pathname} pathname={pathname}>
          <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/feed" element={<FeedPage />} />
            <Route path="/category/:categoryId" element={<RecommendedPage />} />
            <Route path="/studio/:studioId" element={<RecommendedPage />} />
            <Route path="/similar-movies/:movieId" element={<SimilarMoviesPage />} />
            <Route path="/movie/:id" element={<MovieDetail />} />
            <Route path="/movie/:id/trailer" element={<TrailerPage />} />
            <Route path="/triller" element={<TrillerPage />} />
            <Route path="/triller/:id" element={<TrillerPage />} />
            <Route path="/recommended" element={<RecommendedPage />} />
            <Route path="/recommended/trailers" element={<TrailerRecommendedPage />} />
            <Route path="/recommended/parda-ortida" element={<TrillerRecommendedPage />} />
            <Route path="/recommended/hozir-trendda" element={<RecommendedPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/user/:id" element={<PublicProfilePage />} />
            <Route path="/shorts" element={<ShortsPage />} />
            <Route path="/music" element={<MusicPage />} />
            <Route path="/music/shorts" element={<MusicShortsPage />} />
            <Route path="/music/more" element={<MusicMorePage />} />
            <Route path="/music/more/:section" element={<MusicMorePage />} />
            <Route path="/music/artist/:id" element={<ArtistDetail />} />
            <Route path="/music/album/:id" element={<MusicAlbumDetail />} />
            <Route path="/music/video/:id" element={<VideoPage />} />
            <Route path="/music/:id" element={<MusicDetailWithKey />} />
            <Route path="/actor/:id" element={<ActorsPage />} />
            <Route path="/channel" element={<ChanelPage />} />
            <Route path="/channel/:id" element={<ChanelPage />} />
            <Route path="/like-history" element={<LikeHistoryPage />} />
            <Route path="/messages" element={<MessagePage />} />
            <Route path="/chats/:userId" element={<ChatsPage />} />
            <Route path="/groups/:groupId" element={<GroupChatsPage />} />
            <Route path="/rating-page" element={<RatingPage />} />
            <Route path="/:slug" element={<GroupInvitePage />} />
          </Routes>
          </Suspense>
          </RouteLoadBoundary>
        </main>
        <NavbarMobile />
        <AuthModalHost />
      </div>
      </SidebarProvider>
    </PullToRefresh>
  );
}

function CatalogProviders() {
  const { pathname, search, key } = useLocation();
  const { home, movieDetail, similarPage, pagedMoviePage, isolatedRoute, musicHome, musicArtistDetail, onDemand, initialKeys } =
    catalogRoutePolicy(pathname, search);
  const [demand, setDemand] = useState(null);
  const request = useCallback((keys) => {
    if (!onDemand) return;
    setDemand((previous) => {
      const active = previous?.routeKey === key ? previous.keys : [];
      if (keys.every((resource) => active.includes(resource))) return previous;
      return { routeKey: key, keys: [...new Set([...active, ...keys])] };
    });
  }, [onDemand, key]);
  const keys = [...initialKeys, ...(demand?.routeKey === key ? demand.keys : [])];
  return (
    <HomeResourcesContext.Provider value={{ home, movieDetail, similarPage, pagedMoviePage, isolatedRoute, musicHome, musicArtistDetail, onDemand, request, keys }}>
      <MoviesApiProvider>
        <ActorsApiProvider>
          <MusicApiProvider>
            <ContentLanguageProvider>
              <MusicPlayerProvider>
                <MiniVideoPlaybackProvider>
                  <LoadingProvider>
                    <TrailerFeedProvider><AppShell /></TrailerFeedProvider>
                  </LoadingProvider>
                </MiniVideoPlaybackProvider>
              </MusicPlayerProvider>
            </ContentLanguageProvider>
          </MusicApiProvider>
        </ActorsApiProvider>
      </MoviesApiProvider>
    </HomeResourcesContext.Provider>
  );
}

function App() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <PersistGate loading={null} persistor={persistor}>
          <AuthSessionBootstrap />
          <PresenceBootstrap />
          <GroupLiveBootstrap />
          <WishlistBootstrap />
          <FollowingBootstrap />
          <RepostsBootstrap />
          <ReactionsBootstrap />
          <ViewedMoviesProvider>
            <Router unstable_useTransitions={false}><CatalogProviders /></Router>
          </ViewedMoviesProvider>
        </PersistGate>
      </QueryClientProvider>
    </Provider>
  );
}

export default App;
