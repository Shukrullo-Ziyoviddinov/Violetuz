const pagedCategories = new Set([
  'koreaDrama',
  'kinolar',
  'worldMovies',
  'animations',
  'turkishSeries',
  'russianMovies',
  'tvSeries',
  'actionMovies',
  'horrorMovies',
  'anime',
  'adventureMovies',
]);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
