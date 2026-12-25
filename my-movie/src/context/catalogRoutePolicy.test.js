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
  expect(policy.initialKeys).toEqual(['musicHomeMeta', 'videoBanners']);
  expect(policy.musicHome).toBe(true);
});

test('artist page loads its artist profile and sections on demand', () => {
  expect(catalogRoutePolicy('/music/artist/4').initialKeys).toEqual([]);
});

test.each(['/music/10', '/music/video/5'])(
  '%s loads its primary item before the catalogs',
  (path) => {
    expect(catalogRoutePolicy(path).initialKeys).toEqual([]);
  }
);

test('album detail retains its catalog for tracks', () => {
  expect(catalogRoutePolicy('/music/album/3').initialKeys).toEqual(['musicCatalog']);
});

test('movie home and detail keep their existing demand policy', () => {
  expect(catalogRoutePolicy('/').home).toBe(true);
  expect(catalogRoutePolicy('/movie/9').movieDetail).toBe(true);
  expect(catalogRoutePolicy('/category/topRated').pagedMoviePage).toBe(true);
});
