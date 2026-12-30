const musicService = require('../services/music.service');
const { sendSuccess } = require('../utils/response');

const getMusicList = async (req, res) => {
  const { categoryNameMusic, artistId, search, ids, view, offset, limit } = req.query;
  const result = await musicService.getAll({
    categoryNameMusic,
    artistId,
    search,
    ids,
    view,
    offset,
    limit,
  });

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

const getMusicById = async (req, res) => {
  const music = await musicService.getById(req.params.id);
  sendSuccess(res, { data: music });
};

const getMusicByCategory = async (req, res) => {
  const items = await musicService.getByCategory(req.params.categoryNameMusic);
  sendSuccess(res, {
    categoryNameMusic: req.params.categoryNameMusic,
    count: items.length,
    data: items,
  });
};

const getMusicByArtist = async (req, res) => {
  const items = await musicService.getByArtist(req.params.artistId);
  sendSuccess(res, {
    artistId: req.params.artistId,
    count: items.length,
    data: items,
  });
};

const { hydrateMusicWindowRows } = require('../utils/hydrateMusicWindow');
const {
  hasPaginationParams,
  readPaginationParams,
  paginateArray,
} = require('../utils/paginateFeed');

const getRecentlyUploaded = async (req, res) => {
  const items = await musicService.getRecentlyUploaded();
  if (hasPaginationParams(req.query)) {
    const { offset, limit, version } = readPaginationParams(req.query, {}, 10);
    const page = paginateArray(items, { offset, limit, version });
    const hydrated = await hydrateMusicWindowRows(page.items, 'music');
    return sendSuccess(res, {
      limit: 20,
      count: hydrated.items.length,
      total: page.total,
      hasMore: page.hasMore,
      nextOffset: page.nextOffset,
      version: page.version,
      items: hydrated.items,
      artists: hydrated.artists,
    });
  }
  if (req.query?.hydrate === '1' || req.query?.hydrate === 'true') {
    const hydrated = await hydrateMusicWindowRows(items, 'music');
    return sendSuccess(res, {
      limit: 20,
      count: hydrated.items.length,
      items: hydrated.items,
      artists: hydrated.artists,
    });
  }
  sendSuccess(res, {
    limit: 20,
    count: items.length,
    items,
  });
};

module.exports = {
  getMusicList,
  getMusicById,
  getMusicByCategory,
  getMusicByArtist,
  getRecentlyUploaded,
};
