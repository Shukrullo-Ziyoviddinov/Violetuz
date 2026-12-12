const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const groupService = require('../services/group.service');
const groupMessages = require('../services/group.messages.service');
const groupVoice = require('../services/group.voice.service');
const { attachGroupStream } = require('../live');

const checkUsername = asyncHandler(async (req, res) => {
  const result = await groupService.checkGroupUsernameAvailability(
    req.query.username,
    req.query.exclude
  );
  return sendSuccess(res, { data: result });
});

const createGroup = asyncHandler(async (req, res) => {
  const ownerId = req.authUser?._id;
  const data = await groupService.createGroup({
    ownerId,
    name: req.body?.name,
    description: req.body?.description,
    avatar: req.body?.avatar,
    visibility: req.body?.visibility,
    username: req.body?.username,
    memberIds: req.body?.memberIds,
  });
  return sendSuccess(res, { data }, 201);
});

const listMyGroups = asyncHandler(async (req, res) => {
  const data = await groupService.listMyGroups(req.authUser?._id);
  return sendSuccess(res, { data: { items: data } });
});

const listOwnedGroups = asyncHandler(async (req, res) => {
  const data = await groupService.listOwnedGroups(req.authUser?._id);
  return sendSuccess(res, { data: { items: data } });
});

const listMemberCandidates = asyncHandler(async (req, res) => {
  const data = await groupService.listMemberCandidates(req.authUser?._id);
  return sendSuccess(res, { data: { items: data } });
});

const getGroup = asyncHandler(async (req, res) => {
  const data = await groupService.getGroupForViewer(req.authUser?._id, req.params.id);
  return sendSuccess(res, { data });
});

const lookupGroup = asyncHandler(async (req, res) => {
  const data = await groupService.lookupGroupBySlug(req.authUser?._id, req.params.slug);
  return sendSuccess(res, { data });
});

const visitGroup = asyncHandler(async (req, res) => {
  const data = await groupService.assertGroupVisit(req.authUser?._id, req.params.id);
  return sendSuccess(res, { data });
});

const joinGroup = asyncHandler(async (req, res) => {
  const data = await groupService.joinGroupBySlug(req.authUser?._id, req.params.slug);
  return sendSuccess(res, { data });
});

const hideGroup = asyncHandler(async (req, res) => {
  const data = await groupService.hideGroupForMe(req.authUser?._id, req.params.id);
  return sendSuccess(res, { data });
});

const deleteGroup = asyncHandler(async (req, res) => {
  const data = await groupService.deleteGroupForever(req.authUser?._id, req.params.id);
  return sendSuccess(res, { data });
});

const updateGroup = asyncHandler(async (req, res) => {
  const data = await groupService.updateGroupProfile(req.authUser?._id, req.params.id, {
    name: req.body?.name,
    description: req.body?.description,
    visibility: req.body?.visibility,
    username: req.body?.username,
    avatar: req.body?.avatar,
    rotateSecret: req.body?.rotateSecret === true,
  });
  return sendSuccess(res, { data });
});

const appointAdmin = asyncHandler(async (req, res) => {
  const data = await groupService.appointAdmin(req.authUser?._id, req.params.id, {
    userId: req.body?.userId,
    title: req.body?.title,
    rights: req.body?.rights,
  });
  return sendSuccess(res, { data });
});

const setWriteAccess = asyncHandler(async (req, res) => {
  const data = await groupService.setGroupWriteAccess(
    req.authUser?._id,
    req.params.id,
    req.body?.writeAccess
  );
  return sendSuccess(res, { data });
});

const setAllowMedia = asyncHandler(async (req, res) => {
  const data = await groupService.setGroupAllowMedia(
    req.authUser?._id,
    req.params.id,
    req.body?.allowMedia
  );
  return sendSuccess(res, { data });
});

const setPinAccess = asyncHandler(async (req, res) => {
  const data = await groupService.setGroupPinAccess(
    req.authUser?._id,
    req.params.id,
    req.body?.pinAccess
  );
  return sendSuccess(res, { data });
});

const restrictWrite = asyncHandler(async (req, res) => {
  const data = await groupService.restrictWrite(req.authUser?._id, req.params.id, {
    userId: req.body?.userId,
    duration: req.body?.duration,
  });
  return sendSuccess(res, { data });
});

const blockMember = asyncHandler(async (req, res) => {
  const data = await groupService.blockMember(req.authUser?._id, req.params.id, {
    userId: req.body?.userId,
  });
  return sendSuccess(res, { data });
});

const unblockMember = asyncHandler(async (req, res) => {
  const data = await groupService.unblockMember(req.authUser?._id, req.params.id, {
    userId: req.body?.userId,
  });
  return sendSuccess(res, { data });
});

const addMembers = asyncHandler(async (req, res) => {
  const data = await groupService.addMembersToGroup(req.authUser?._id, req.params.id, req.body?.memberIds);
  return sendSuccess(res, { data });
});

const kickMember = asyncHandler(async (req, res) => {
  const data = await groupService.kickMember(req.authUser?._id, req.params.id, {
    userId: req.body?.userId,
  });
  return sendSuccess(res, { data });
});

const streamMessages = (req, res) => {
  attachGroupStream(req.authUser?._id, req, res);
};

const listMessages = asyncHandler(async (req, res) => {
  const data = await groupMessages.listGroupMessages(req.authUser?._id, req.params.id);
  return sendSuccess(res, { data: { items: data } });
});

const sendMessage = asyncHandler(async (req, res) => {
  const data = await groupMessages.sendGroupMessage(req.authUser?._id, req.params.id, req.body || {});
  return sendSuccess(res, { data }, 201);
});

const sendVoice = asyncHandler(async (req, res) => {
  const data = await groupVoice.sendGroupVoice(
    req.authUser?._id,
    req.params.id,
    req.params.draftId,
    req.body,
    req.query?.replyTo
  );
  return sendSuccess(res, { data }, 201);
});

const getVoice = asyncHandler(async (req, res) => {
  const audio = await groupVoice.readGroupVoice(
    req.authUser?._id,
    req.params.id,
    req.params.messageId,
    req.get('Range'),
    res
  );
  if (!audio) return undefined;
  return groupVoice.pipeGroupVoice(audio, req, res);
});

const viewVideo = asyncHandler(async (req, res) => {
  const data = await groupMessages.viewGroupVideo(
    req.authUser?._id,
    req.params.id,
    req.params.messageId
  );
  return sendSuccess(res, { data });
});

const reactMessage = asyncHandler(async (req, res) => {
  const data = await groupMessages.reactGroupMessage(
    req.authUser?._id,
    req.params.id,
    req.params.messageId,
    req.body?.emoji,
    req.body?.emojiId
  );
  return sendSuccess(res, { data });
});

const editMessage = asyncHandler(async (req, res) => {
  const data = await groupMessages.editGroupMessage(
    req.authUser?._id,
    req.params.id,
    req.params.messageId,
    req.body?.text
  );
  return sendSuccess(res, { data });
});

const pinMessage = asyncHandler(async (req, res) => {
  const data = await groupMessages.pinGroupMessage(
    req.authUser?._id,
    req.params.id,
    req.params.messageId,
    req.body?.forAll === true || req.body?.forPeer === true
  );
  return sendSuccess(res, { data });
});

const unpinMessage = asyncHandler(async (req, res) => {
  const data = await groupMessages.unpinGroupMessage(
    req.authUser?._id,
    req.params.id,
    req.params.messageId
  );
  return sendSuccess(res, { data });
});

const removeMessage = asyncHandler(async (req, res) => {
  const data = await groupMessages.removeGroupMessage(
    req.authUser?._id,
    req.params.id,
    req.params.messageId,
    req.body?.forAll === true || req.body?.forPeer === true
  );
  return sendSuccess(res, { data });
});

module.exports = {
  checkUsername,
  createGroup,
  listMemberCandidates,
  listMyGroups,
  listOwnedGroups,
  streamMessages,
  getGroup,
  lookupGroup,
  visitGroup,
  joinGroup,
  hideGroup,
  deleteGroup,
  updateGroup,
  appointAdmin,
  restrictWrite,
  setWriteAccess,
  setAllowMedia,
  setPinAccess,
  kickMember,
  blockMember,
  unblockMember,
  addMembers,
  listMessages,
  sendMessage,
  sendVoice,
  getVoice,
  viewVideo,
  reactMessage,
  editMessage,
  pinMessage,
  unpinMessage,
  removeMessage,
};
