const { Router } = require('express');
const publicProfileController = require('../controllers/publicProfile.controller');
const { optionalAuth } = require('../middleware/auth.middleware');

/**
 * Ochiq profil o‘qish. Login shart emas.
 * Base: /api/users
 */
const router = Router();

router.get('/:id/share', publicProfileController.getPublicProfileShare);
router.get('/:id', optionalAuth, publicProfileController.getPublicProfile);

module.exports = router;
