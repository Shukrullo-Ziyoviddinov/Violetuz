const pagedCategories = new Set([
  'koreaDrama',
  'kinolar',
  'worldMovies',
  'animations',
  'turkishSeries',
  'russianMovies',
  'tvSeries',
]);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
