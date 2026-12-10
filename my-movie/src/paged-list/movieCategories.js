const pagedCategories = new Set(['koreaDrama']);

export const isPagedMovieCategory = (category) => pagedCategories.has(category);
