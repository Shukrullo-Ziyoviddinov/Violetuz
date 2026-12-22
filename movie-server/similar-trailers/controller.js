/**
 * .similar-trailers-list so‘rovlari.
 *
 * @module similar-trailers/controller
 */

'use strict';

const { serveSimilarTrailers } = require('./serve.service');
const { sliceSimilarTrailerWindow } = require('./window');
const { sendSuccess } = require('../utils/response');

const sendList = (res, items, window) => {
  if (window?.offset != null) {
    sendSuccess(res, { data: sliceSimilarTrailerWindow(items, window) });
    return;
  }
  sendSuccess(res, {
    count: items.length,
    data: items,
  });
};

const getSimilarTrailers = async (req, res) => {
  const items = await serveSimilarTrailers({
    userId: req.authUser?._id,
  });
  sendList(res, items, req.query);
};

const postGuestSimilarTrailers = async (req, res) => {
  if (req.authUser) {
    const items = await serveSimilarTrailers({ userId: req.authUser._id });
    sendList(res, items, req.body);
    return;
  }

  const items = await serveSimilarTrailers({
    localHistory: req.body?.localHistory,
  });
  sendList(res, items, req.body);
};

module.exports = {
  getSimilarTrailers,
  postGuestSimilarTrailers,
};
