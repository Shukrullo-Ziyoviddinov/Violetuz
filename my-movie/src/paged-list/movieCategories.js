const pagedCategories = new Set(['koreaDrama', 'kinolar', 'worldMovies', 'animations', 'turkishSeries', 'russianMovies']);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
