const { Router } = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const groupController = require('./controllers/group.controller');

const router = Router();

router.get('/username-available', requireAuth, groupController.checkUsername);
router.get('/member-candidates', requireAuth, groupController.listMemberCandidates);
router.get('/', requireAuth, groupController.listMyGroups);
router.post('/', requireAuth, groupController.createGroup);
router.get('/:id/messages', requireAuth, groupController.listMessages);
router.post('/:id/messages', requireAuth, groupController.sendMessage);
router.get('/:id', requireAuth, groupController.getGroup);

module.exports = router;
