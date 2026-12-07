const { Router } = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const groupController = require('./controllers/group.controller');

const router = Router();

router.get('/username-available', requireAuth, groupController.checkUsername);
router.post('/', requireAuth, groupController.createGroup);

module.exports = router;
