const { sendSuccess } = require('../utils/response');
const { lookupUsers } = require('../services/userLookup.service');

const lookup = async (req, res) => {
  const users = await lookupUsers(req.query.q, req.authUser?._id);
  sendSuccess(res, { data: { users } });
};

module.exports = {
  lookup,
};
