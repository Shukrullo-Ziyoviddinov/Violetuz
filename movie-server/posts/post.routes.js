const { Router } = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const { optionalAuth } = require('../middleware/auth.middleware');
const postController = require('./post.controller');

const router = Router();

router.get('/', optionalAuth, asyncHandler(postController.listPosts));
router.get('/:id', optionalAuth, asyncHandler(postController.getPostById));

module.exports = router;
