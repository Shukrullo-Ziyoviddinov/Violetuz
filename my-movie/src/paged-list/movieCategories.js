const pagedCategories = new Set(['koreaDrama', 'kinolar', 'worldMovies', 'animations', 'turkishSeries']);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
