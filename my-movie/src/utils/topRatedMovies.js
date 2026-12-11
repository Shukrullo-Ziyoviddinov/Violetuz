const ratingValue = (value) => (value != null && value !== '' && value !== 'none' ? Number(value) : 0);
const externalRatings = (movie) => [movie.ratingImdb, movie.ratingKinopoisk, movie.ratingNetflix].map(ratingValue);

export const getTopRatedMovies = (movies) => [...movies]
  .filter((movie) => externalRatings(movie).some((rating) => rating > 5))
  .sort((first, second) => Math.max(...externalRatings(second)) - Math.max(...externalRatings(first)));

export function readTopRatedCatalogPage(catalog, { offset, limit, version, filters }) {
  const ranked = getTopRatedMovies(catalog).filter((movie) => {
    if (!filters) return true;
    const { ratingType, rating, country, genres, age } = filters;
    const score = movie[ratingType];
    return (rating == null || (score != null && score !== '' && score !== 'none' &&
      !(ratingType === 'rating' && movie.category === 'anonslar') && Number(score) === Number(rating))) &&
      (country == null || movie.filterCountry === country) &&
      (age == null || movie.ageRestriction === age) &&
      (!genres?.length || genres.some((genre) => movie.filterGenre?.includes(genre)));
  });
  const currentVersion = `catalog:${ranked.map(({ id }) => id).join(',')}`;
  if (version && version !== currentVersion) {
    const error = new Error('Top-rated catalog changed');
    error.status = 409;
    throw error;
  }
  const movies = ranked.slice(offset, offset + Math.min(limit, 40));
  const nextOffset = offset + movies.length;
  return { movies, nextOffset, hasMore: nextOffset < ranked.length, version: currentVersion };
}
