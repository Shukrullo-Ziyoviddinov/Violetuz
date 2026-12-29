'use strict';

const { trailerHomeFeedWeights } = require('../config/trailerHomeFeedWeights');
const { buildTrailerCatalog } = require('../catalog/buildTrailerCatalog');

/** Read all channels before candidate selection. Importing the module does not load Mongoose. */
const readTrailerCatalog = async ({ movieModel, limit, sort } = {}) => {
  const Movie = movieModel || require('../../models/Movie.model');
  const config = trailerHomeFeedWeights.catalog;
  const projection = { _id: 0, title: 1, homeImg: 1, [config.trailersField]: 1 };
  Object.values(config.movieFields).forEach((field) => { projection[field] = 1; });
  config.uploadedAtFields.forEach((field) => { projection[field] = 1; });
  const order = sort || { [config.movieFields.id]: 1 };
  const cap = Number.isInteger(limit) && limit > 0 ? limit : config.maxCatalogMovies;
  let cursor = Movie.find({
    [config.trailersField]: { $type: 'array' },
    [`${config.trailersField}.0`]: { $exists: true },
  }).select(projection).sort(order);
  if (cap > 0 && typeof cursor.limit === 'function') {
    cursor = cursor.limit(cap);
  }
  const movies = await cursor.lean();
  return buildTrailerCatalog(movies);
};

/**
 * 10k+-safe catalog reader for live trailer feeds:
 * uses compound index `{ 'trailersVideo.0': 1, createdAt: -1, id: -1 }` and caps
 * scanned movies to `maxCatalogMovies` so fresh & active channels stay covered
 * without full-scanning the entire movies collection.
 */
const readBoundedTrailerCatalog = (options = {}) =>
  readTrailerCatalog({
    sort: { createdAt: -1, [trailerHomeFeedWeights.catalog.movieFields.id]: -1 },
    limit: trailerHomeFeedWeights.catalog.maxCatalogMovies,
    ...options,
  });

module.exports = { readTrailerCatalog, readBoundedTrailerCatalog };
