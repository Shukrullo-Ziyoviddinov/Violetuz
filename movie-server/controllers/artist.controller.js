const artistService = require('../services/artist.service');
const artistContentService = require('../services/artistContent.service');
const { sendSuccess } = require('../utils/response');

const getArtists = async (req, res) => {
  const { ids, offset, limit } = req.query;
  const result = await artistService.getAll({ ids, offset, limit });
  if (Array.isArray(result)) {
    return sendSuccess(res, {
      count: result.length,
      data: result,
    });
  }
  return sendSuccess(res, {
    count: result.items.length,
    total: result.total,
    hasMore: result.hasMore,
    nextOffset: result.nextOffset,
    data: result.items,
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
