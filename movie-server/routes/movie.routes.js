const { Router } = require('express');
const movieController = require('../controllers/movie.controller');
const asyncHandler = require('../middleware/asyncHandler');
const {
  validateMovieIdParam,
  validateCategoryParam,
  validateMovieListQuery,
} = require('../middleware/validators');
const { optionalAuth } = require('../middleware/auth.middleware');

const router = Router();

router.get(
  '/category/:categoryName',
  validateCategoryParam,
  asyncHandler(movieController.getMoviesByCategory)
);
router.get('/top-rated', asyncHandler(movieController.getTopRatedMovies));
router.get('/window', asyncHandler(movieController.getMoviesWindow));
router.get('/:id/cast-counts', validateMovieIdParam, asyncHandler(movieController.getMovieCastCounts));
router.get('/:id/soundtracks', validateMovieIdParam, asyncHandler(movieController.getMovieSoundtracks));
router.get('/:id/episodes', validateMovieIdParam, asyncHandler(movieController.getMovieEpisodes));
router.get('/:id/media', validateMovieIdParam, asyncHandler(movieController.getMovieMedia));
router.get('/:id', optionalAuth, validateMovieIdParam, asyncHandler(movieController.getMovieById));
router.get('/', validateMovieListQuery, asyncHandler(movieController.getMovies));

module.exports = router;
