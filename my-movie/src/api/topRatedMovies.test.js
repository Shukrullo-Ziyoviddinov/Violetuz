import { fetchTopRatedMovieWindow } from './moviesApi';

jest.mock('./apiBase', () => ({ resolveApiBaseUrl: () => '/api' }));

let originalFetch;
beforeEach(() => { originalFetch = global.fetch; });
afterEach(() => { global.fetch = originalFetch; });

test.each([400, 404, 500])('an unavailable top-rated route (%i) reports its error and only calls the ranked endpoint', async (status) => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status });
  const filters = { genres: ['Drama'] };
  await expect(fetchTopRatedMovieWindow({ offset: 0, limit: 1, filters })).rejects.toMatchObject({ status });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toContain('/api/movies/top-rated?');
});

test('a working endpoint serves its ranked cards without reading the catalog', async () => {
  const data = { movies: [{ id: 7 }], nextOffset: 1, hasMore: true, version: 'server-ranking' };
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ data }) });
  await expect(fetchTopRatedMovieWindow({ offset: 0, limit: 1 })).resolves.toEqual(data);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('an empty server response is respected, including an empty filtered result', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: { movies: [], nextOffset: 0, hasMore: false, version: 'empty' } }),
  });
  const first = await fetchTopRatedMovieWindow({ offset: 0, limit: 1, filters: { genres: ['Drama'] } });
  expect(first.movies).toEqual([]);
  expect(first.hasMore).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('does not append catalog results to a server-ranked list after an error', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 409 });
  await expect(fetchTopRatedMovieWindow({ offset: 1, limit: 1, version: 'server-ranking' }))
    .rejects.toMatchObject({ status: 409 });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('a repeated request after a network failure uses the same offset, limit, version and filters', async () => {
  const data = { movies: [{ id: 9 }], nextOffset: 3, hasMore: false, version: 'server-ranking' };
  global.fetch = jest.fn().mockRejectedValueOnce(new Error('Network unavailable'))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data }) });
  const request = { offset: 2, limit: 1, version: 'server-ranking', filters: { genres: ['Drama'] } };
  await expect(fetchTopRatedMovieWindow(request)).rejects.toThrow('Network unavailable');
  await expect(fetchTopRatedMovieWindow(request)).resolves.toEqual(data);
  expect(fetch.mock.calls[0][0]).toBe(fetch.mock.calls[1][0]);
  expect(fetch.mock.calls[0][0]).toContain('/api/movies/top-rated?');
});
