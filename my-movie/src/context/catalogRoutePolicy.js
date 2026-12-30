import { isPagedMovieCategory } from '../paged-list/movieCategories';

export function catalogRoutePolicy(pathname, search = '') {
  const home = pathname === '/';
  const movieDetail = /^\/movie\/[^/]+\/?$/i.test(pathname);
  const similarPage = /^\/similar-movies\/[^/]+\/?$/i.test(pathname);
  const category = pathname.match(/^\/category\/([^/]+)\/?$/)?.[1];
  const studioPage = /^\/studio\/[^/]+\/?$/i.test(pathname);
  const trendingPage = /^\/recommended\/hozir-trendda\/?$/i.test(pathname);
  const pagedMoviePage = pathname === '/recommended' ||
    trendingPage ||
    Boolean(category) ||
    category === 'topRated' || isPagedMovieCategory(category) || studioPage;
  const chatRoute = /^\/(?:messages\/?|chats\/[^/]+\/?|groups\/[^/]+\/?)$/i.test(pathname);
  const channelRoute = /^\/channel\/[^/]+\/?$/i.test(pathname);
  const trillerRoute = /^\/triller(?:\/[^/]+)?\/?$/i.test(pathname);
  const trailerRoute = /^\/movie\/[^/]+\/trailer\/?$/i.test(pathname);
  const actorDetail = /^\/actor\/[^/]+\/?$/i.test(pathname);
  const wishlistRoute = /^\/wishlist\/?$/i.test(pathname);
  const shortsRoute = /^\/shorts\/?$/i.test(pathname) || /^\/music\/shorts\/?$/i.test(pathname);
  const musicRoute = /^\/music(?:\/.*)?$/i.test(pathname);
  const musicHome = /^\/music\/?$/i.test(pathname);
  const musicMorePage = /^\/music\/more(?:\/.*)?$/i.test(pathname);
  const musicAlbumDetail = /^\/music\/album\/[^/]+\/?$/i.test(pathname);
  const musicArtistDetail = /^\/music\/artist\/[^/]+\/?$/i.test(pathname);
  const musicTrackDetail = /^\/music\/\d+\/?$/i.test(pathname);
  const musicVideoDetail = /^\/music\/video\/[^/]+\/?$/i.test(pathname);
  const isolatedRoute = chatRoute || channelRoute || trillerRoute || trailerRoute || actorDetail || wishlistRoute || shortsRoute || musicRoute;
  const onDemand = home || movieDetail || similarPage || pagedMoviePage || isolatedRoute;
  const initialKeys = musicRoute && !shortsRoute && !musicTrackDetail && !musicVideoDetail && !musicArtistDetail && !musicAlbumDetail
    ? ['musicHomeMeta']
    : [];

  return { home, movieDetail, similarPage, trendingPage, pagedMoviePage, isolatedRoute, actorDetail, shortsRoute, musicHome, musicMorePage, musicAlbumDetail, musicArtistDetail, onDemand, initialKeys };
}
