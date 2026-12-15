const { Router } = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const postController = require('./post.controller');

const router = Router();

router.get('/', asyncHandler(postController.listPosts));
router.get('/:id', asyncHandler(postController.getPostById));

module.exports = router;
