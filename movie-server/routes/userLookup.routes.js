const { Router } = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { optionalAuth } = require('../middleware/auth.middleware');
const userLookupController = require('../controllers/userLookup.controller');

/**
 * User username qidiruvi. Katta /search dan alohida.
 * Base: /api/users
 */
const router = Router();

router.get('/lookup', optionalAuth, asyncHandler(userLookupController.lookup));

module.exports = router;
