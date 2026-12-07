const asyncHandler = require('../../middleware/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const groupService = require('../services/group.service');

const checkUsername = asyncHandler(async (req, res) => {
  const result = await groupService.checkGroupUsernameAvailability(req.query.username);
  return sendSuccess(res, { data: result });
});

const createGroup = asyncHandler(async (req, res) => {
  const ownerId = req.authUser?._id;
  const data = await groupService.createGroup({
    ownerId,
    name: req.body?.name,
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

const listMemberCandidates = asyncHandler(async (req, res) => {
  const data = await groupService.listMemberCandidates(req.authUser?._id);
  return sendSuccess(res, { data: { items: data } });
});

const getGroup = asyncHandler(async (req, res) => {
  const data = await groupService.getGroupForMember(req.authUser?._id, req.params.id);
  return sendSuccess(res, { data });
});

module.exports = {
  checkUsername,
  createGroup,
  listMemberCandidates,
  listMyGroups,
  getGroup,
};
