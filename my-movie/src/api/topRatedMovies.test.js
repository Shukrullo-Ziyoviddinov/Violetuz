import { fetchTopRatedMovieWindow } from './moviesApi';

jest.mock('./apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));

const catalog = [
  { id: 9, ratingImdb: 8, filterGenre: ['Drama'] },
  { id: 3, ratingNetflix: 9, filterGenre: ['Drama'] },
  { id: 7, ratingImdb: 10, filterGenre: ['Action'] },
  { id: 1, ratingImdb: 5, filterGenre: ['Drama'] },
];

let originalFetch;
beforeEach(() => { originalFetch = global.fetch; });
afterEach(() => { global.fetch = originalFetch; });

test.each([400, 404, 500])('an unavailable top-rated route (%i) continues from the loaded catalog', async (status) => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status });
  const readCatalog = jest.fn().mockResolvedValue(catalog);
  const filters = { genres: ['Drama'] };
  const first = await fetchTopRatedMovieWindow({ offset: 0, limit: 1, readCatalog, filters });
  expect(first.movies.map(({ id }) => id)).toEqual([3]);
  const next = await fetchTopRatedMovieWindow({ offset: first.nextOffset, limit: 1, version: first.version, readCatalog, filters });
  expect(next.movies.map(({ id }) => id)).toEqual([9]);
  expect(next.hasMore).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('a working endpoint serves its ranked cards without reading the catalog', async () => {
  const data = { movies: [{ id: 7 }], nextOffset: 1, hasMore: true, version: 'server-ranking' };
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data }) });
  const readCatalog = jest.fn();
  await expect(fetchTopRatedMovieWindow({ offset: 0, limit: 1, readCatalog })).resolves.toEqual(data);
  expect(readCatalog).not.toHaveBeenCalled();
});

test('an empty server response still displays qualifying movies from the loaded catalog', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: { movies: [], nextOffset: 0, hasMore: false, version: 'empty' } }),
  });
  const readCatalog = jest.fn().mockResolvedValue(catalog);
  const first = await fetchTopRatedMovieWindow({ offset: 0, limit: 1, readCatalog });
  expect(first.movies.map(({ id }) => id)).toEqual([7]);
  expect(first.hasMore).toBe(true);
});

test('does not append catalog results to a server-ranked list after an error', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 409 });
  const readCatalog = jest.fn();
  await expect(fetchTopRatedMovieWindow({ offset: 1, limit: 1, version: 'server-ranking', readCatalog }))
    .rejects.toMatchObject({ status: 409 });
  expect(readCatalog).not.toHaveBeenCalled();
});
