const { Router, raw } = require('express');
const { rateLimit } = require('express-rate-limit');
const { optionalAuth, requireAuth } = require('../middleware/auth.middleware');
const groupController = require('./controllers/group.controller');
const { MAX_BYTES } = require('../message/microphone/voiceAudio');

const router = Router();

const limitVoiceUploads = rateLimit({
  windowMs: 60_000,
  limit: 15,
  keyGenerator: (req) => String(req.authUser._id),
  message: { success: false, message: 'Juda ko‘p so‘rov. Bir daqiqadan keyin urinib ko‘ring.' },
});

router.get('/username-available', requireAuth, groupController.checkUsername);
router.get('/member-candidates', requireAuth, groupController.listMemberCandidates);
router.get('/stream', requireAuth, groupController.streamMessages);
router.get('/invite/:slug', optionalAuth, groupController.lookupGroup);
router.post('/invite/:slug/join', requireAuth, groupController.joinGroup);
router.get('/owned', requireAuth, groupController.listOwnedGroups);
router.get('/', requireAuth, groupController.listMyGroups);
router.post('/', requireAuth, groupController.createGroup);
router.post(
  '/:id/messages/voice/:draftId',
  requireAuth,
  limitVoiceUploads,
  raw({ type: 'audio/wav', limit: MAX_BYTES, inflate: false }),
  groupController.sendVoice
);
router.get('/:id/messages/:messageId/voice', requireAuth, groupController.getVoice);
router.post('/:id/messages/:messageId/view', requireAuth, groupController.viewVideo);
router.post('/:id/messages/:messageId/react', requireAuth, groupController.reactMessage);
router.post('/:id/messages/:messageId/pin', requireAuth, groupController.pinMessage);
router.post('/:id/messages/:messageId/unpin', requireAuth, groupController.unpinMessage);
router.post('/:id/messages/:messageId/delete', requireAuth, groupController.removeMessage);
router.patch('/:id/messages/:messageId', requireAuth, groupController.editMessage);
router.get('/:id/messages', requireAuth, groupController.listMessages);
router.post('/:id/messages', requireAuth, groupController.sendMessage);
router.post('/:id/hide', requireAuth, groupController.hideGroup);
router.post('/:id/admins', requireAuth, groupController.appointAdmin);
router.post('/:id/restrict-write', requireAuth, groupController.restrictWrite);
router.post('/:id/write-access', requireAuth, groupController.setWriteAccess);
router.post('/:id/allow-media', requireAuth, groupController.setAllowMedia);
router.post('/:id/pin-access', requireAuth, groupController.setPinAccess);
router.post('/:id/kick-member', requireAuth, groupController.kickMember);
router.post('/:id/block-member', requireAuth, groupController.blockMember);
router.post('/:id/unblock-member', requireAuth, groupController.unblockMember);
router.post('/:id/members', requireAuth, groupController.addMembers);
router.get('/:id/visit', optionalAuth, groupController.visitGroup);
router.patch('/:id', requireAuth, groupController.updateGroup);
router.delete('/:id', requireAuth, groupController.deleteGroup);
router.get('/:id', requireAuth, groupController.getGroup);

module.exports = router;
