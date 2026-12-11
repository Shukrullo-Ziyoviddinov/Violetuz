const pagedCategories = new Set(['koreaDrama', 'kinolar', 'worldMovies']);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
