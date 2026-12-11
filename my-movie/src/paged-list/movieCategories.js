const pagedCategories = new Set(['koreaDrama', 'kinolar']);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
