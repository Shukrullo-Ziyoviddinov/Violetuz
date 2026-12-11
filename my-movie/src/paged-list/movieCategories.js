const pagedCategories = new Set(['koreaDrama', 'kinolar', 'worldMovies', 'animations']);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
