const artistService = require('../services/artist.service');
const artistContentService = require('../services/artistContent.service');
const { sendSuccess } = require('../utils/response');

const getArtists = async (_req, res) => {
  const items = await artistService.getAll();
  sendSuccess(res, {
    count: items.length,
    data: items,
  });
};

const getArtistById = async (req, res) => {
  const item = await artistService.getById(req.params.id);
  sendSuccess(res, { data: item });
};

const getArtistContent = async (req, res) => {
  const { kind = 'music', offset = 0, limit = 24 } = req.query;
  if (kind === 'summary') {
    const data = await artistContentService.getArtistContentSummary(req.params.id);
    sendSuccess(res, { data });
    return;
  }
  const data = await artistContentService.getArtistContentWindow({
    artistId: req.params.id,
    kind,
    offset,
    limit,
  });
  sendSuccess(res, { data });
};

module.exports = {
  getArtists,
  getArtistById,
  getArtistContent,
};
