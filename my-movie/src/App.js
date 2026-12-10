import React from 'react';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Navbar from './components/Navbar/Navbar';
import NavbarMobile from './components/Navbar/NavbarMobile';
import Home from './pages/Home';
import FeedPage from './pages/feedPage';
import RecommendedPage from './pages/RecommendedPage';
import TrailerRecommendedPage from './trailer-home-feed/TrailerRecommendedPage';
import TrillerRecommendedPage from './components/Triller/TrillerRecommendedPage';
import { TrailerFeedProvider } from './trailer-home-feed/TrailerFeedContext';
import WishlistPage from './pages/WishlistPage';
import ProfilePage from './pages/ProfilePage';
import PublicProfilePage from './pages/PublicProfilePage';
import ShortsPage from './pages/ShortsPage';
import MusicPage from './pageMusic/MusicPage';
import MusicShortsPage from './pageMusic/MusicShortsPage';
import MusicDetail from './pageMusic/MusicDetail';
import VideoPage from './pageMusic/VideoPage';
import MusicAlbumDetail from './pageMusic/MusicAlbumDetail';
import MusicMorePage from './pageMusic/MusicMorePage';
import ArtistDetail from './pageMusic/ArtistDetail';
import ActorsPage from './pages/ActorsPage';
import ChanelPage from './pages/ChanelPage';
import LikeHistoryPage from './pages/LikeHistoryPage';
import MessagePage from './pages/MessagePage';
import ChatsPage from './pages/ChatsPage';
import GroupChatsPage from './pages/GroupChatsPage';
import GroupInvitePage from './pages/GroupInvitePage';
import RatingPage from './pages/RatingPage';
import TrailerPage from './pages/TrailerPage';
import TrillerPage from './pages/TrillerPage';
import AdminPage from './pages/admin/AdminPage';
import MovieDetail from './components/MovieDetail/MovieDetail';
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
import { store, persistor } from './store/store';
import './App.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Avoid focus storms: ~24 catalog queries were refetching in parallel and
      // hitting Render's 429 (shown in the browser as a CORS error).
      refetchOnWindowFocus: false,
      staleTime: 5 * 60_000,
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

  if (isAdmin) {
    return (
      <>
        <Routes>
          <Route path="/admin/*" element={<AdminPage />} />
        </Routes>
        <AuthModalHost />
      </>
    );
  }

  return (
    <PullToRefresh>
      <div className="App">
        <Navbar />
        <main className="App-main">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/feed" element={<FeedPage />} />
            <Route path="/category/:categoryId" element={<RecommendedPage />} />
            <Route path="/similar-movies/:movieId" element={<RecommendedPage />} />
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
        </main>
        <NavbarMobile />
        <AuthModalHost />
      </div>
    </PullToRefresh>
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
            <MoviesApiProvider>
              <ActorsApiProvider>
              <MusicApiProvider>
                <Router>
                  <ContentLanguageProvider>
                    <MusicPlayerProvider>
                      <MiniVideoPlaybackProvider>
                        <LoadingProvider>
                          <TrailerFeedProvider><AppShell /></TrailerFeedProvider>
                        </LoadingProvider>
                      </MiniVideoPlaybackProvider>
                    </MusicPlayerProvider>
                  </ContentLanguageProvider>
                </Router>
              </MusicApiProvider>
              </ActorsApiProvider>
            </MoviesApiProvider>
          </ViewedMoviesProvider>
        </PersistGate>
      </QueryClientProvider>
    </Provider>
  );
}

export default App;
