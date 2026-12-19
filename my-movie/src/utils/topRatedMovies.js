const ratingValue = (value) => (value != null && value !== '' && value !== 'none' ? Number(value) : 0);
const externalRatings = (movie) => [movie.ratingImdb, movie.ratingKinopoisk, movie.ratingNetflix].map(ratingValue);

export const getTopRatedMovies = (movies) => [...movies]
  .filter((movie) => externalRatings(movie).some((rating) => rating > 5))
  .sort((first, second) => Math.max(...externalRatings(second)) - Math.max(...externalRatings(first)));
