/**
 * GET  /api/music-home-feed                         cookie user, music_home_feed_cache
 * POST /api/music-home-feed/guest                   auth yo'q, yozuv yo'q
 * GET  /api/music-home-feed/channel/:channelId      kanal, keshga yozilmaydi
 * POST /api/music-home-feed/channel/:channelId/guest
 *
 * @module music-home-feed/routes
 */

'use strict';

const { Router } = require('express');
const { requireAuth } = require('../../middleware/auth.middleware');
const { guestMusicHomeFeedRateLimit } = require('../middleware/guestRateLimit');
const { postGuestMusicFeed } = require('../controllers/guest.controller');
const { getLoginMusicFeedHandler } = require('../controllers/login.controller');
const {
  getChannelMusicFeedHandler,
  postChannelGuestMusicFeed,
} = require('../controllers/channel.controller');
const {
  getSearchForYouHandler,
  postGuestSearchForYouHandler,
  getChannelSearchForYouHandler,
  postChannelGuestSearchForYouHandler,
} = require('../controllers/searchForYou.controller');

const router = Router();

router.get('/search-for-you', requireAuth, getSearchForYouHandler);
router.post('/search-for-you/guest', guestMusicHomeFeedRateLimit, postGuestSearchForYouHandler);
router.get('/channel/:channelId/search-for-you', requireAuth, getChannelSearchForYouHandler);
router.post(
  '/channel/:channelId/search-for-you/guest',
  guestMusicHomeFeedRateLimit,
  postChannelGuestSearchForYouHandler
);
router.get('/channel/:channelId', requireAuth, getChannelMusicFeedHandler);
router.post('/channel/:channelId/guest', guestMusicHomeFeedRateLimit, postChannelGuestMusicFeed);
router.post('/guest', guestMusicHomeFeedRateLimit, postGuestMusicFeed);
router.get('/', requireAuth, getLoginMusicFeedHandler);

module.exports = router;
