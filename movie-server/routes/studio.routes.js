const { Router } = require('express');
const studioController = require('../controllers/studio.controller');
const asyncHandler = require('../middleware/asyncHandler');
const {
  validateStudioIdParam,
  validateStudioListQuery,
} = require('../middleware/validators');

const router = Router();

router.get('/', validateStudioListQuery, asyncHandler(studioController.getStudios));
router.get('/:id/movies', validateStudioIdParam, asyncHandler(studioController.getStudioMovies));
router.get('/:id', validateStudioIdParam, asyncHandler(studioController.getStudioById));

module.exports = router;
