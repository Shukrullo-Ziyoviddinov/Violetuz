const studioService = require('../services/studio.service');
const { sendSuccess } = require('../utils/response');

const getStudios = async (req, res) => {
  const { search } = req.query;
  const items = await studioService.getAll({ search });

  sendSuccess(res, {
    count: items.length,
    data: items,
  });
};

const getStudioById = async (req, res) => {
  const item = await studioService.getById(req.params.id);
  sendSuccess(res, { data: item });
};

module.exports = {
  getStudios,
  getStudioById,
};
