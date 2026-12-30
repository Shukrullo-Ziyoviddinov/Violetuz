import { catalogRoutePolicy } from './catalogRoutePolicy';

test.each(['/messages', '/chats/42', '/groups/7', '/triller', '/triller/9'])(
  '%s keeps catalog queries on demand',
  (path) => {
    const policy = catalogRoutePolicy(path);
    expect(policy.onDemand).toBe(true);
    expect(policy.isolatedRoute).toBe(true);
    expect(policy.initialKeys).toEqual([]);
  }
);

test('music home requests music home metadata and video banners only', () => {
  const policy = catalogRoutePolicy('/music');
  expect(policy.initialKeys).toEqual(['musicHomeMeta']);
  expect(policy.musicHome).toBe(true);
});

test('artist page loads its artist profile and sections on demand', () => {
  expect(catalogRoutePolicy('/music/artist/4').initialKeys).toEqual([]);
});

test.each(['/music/10', '/music/video/5', '/music/album/3'])(
  '%s loads its primary item before the catalogs',
  (path) => {
    expect(catalogRoutePolicy(path).initialKeys).toEqual([]);
  }
);

test('movie home and detail keep their existing demand policy', () => {
  expect(catalogRoutePolicy('/').home).toBe(true);
  expect(catalogRoutePolicy('/movie/9').movieDetail).toBe(true);
  expect(catalogRoutePolicy('/category/topRated').pagedMoviePage).toBe(true);
});

test.each(['/shorts', '/music/shorts'])('%s keeps catalog queries on demand with no initial eager keys', (path) => {
  const policy = catalogRoutePolicy(path);
  expect(policy.onDemand).toBe(true);
  expect(policy.shortsRoute).toBe(true);
  expect(policy.initialKeys).toEqual([]);
});

test('recommended genre and trending routes stay on demand without eager full catalog', () => {
  const genrePolicy = catalogRoutePolicy('/recommended', '?genre=action');
  expect(genrePolicy.onDemand).toBe(true);
  expect(genrePolicy.pagedMoviePage).toBe(true);
  expect(genrePolicy.trendingPage).toBe(false);

  const trendingPolicy = catalogRoutePolicy('/recommended/hozir-trendda');
  expect(trendingPolicy.onDemand).toBe(true);
  expect(trendingPolicy.pagedMoviePage).toBe(true);
  expect(trendingPolicy.trendingPage).toBe(true);

  const wishlistPolicy = catalogRoutePolicy('/wishlist');
  expect(wishlistPolicy.onDemand).toBe(true);
  expect(wishlistPolicy.isolatedRoute).toBe(true);
  expect(wishlistPolicy.initialKeys).toEqual([]);

  const navCatPolicy = catalogRoutePolicy('/category/romantika');
  expect(navCatPolicy.onDemand).toBe(true);
  expect(navCatPolicy.pagedMoviePage).toBe(true);
});
