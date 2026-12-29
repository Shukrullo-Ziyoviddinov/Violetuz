require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');
const { PORT } = require('./config/env');

const RUN_BOOT_PRECOMPUTE =
  String(process.env.RUN_BOOT_PRECOMPUTE || '').trim().toLowerCase() === 'true';

const startServer = async () => {
  try {
    await connectDB();

    // Recommendation jobs: handlers register via routes; cron after DB is ready
    const {
      startTrendingPrecomputeScheduler,
      startRecommendationQueueRecovery,
    } = require('./recommendation/jobs');
    const {
      startMusicRecommendationQueueRecovery,
      startMusicTrendingPrecomputeScheduler,
    } = require('./recommendation-music/jobs');
    const { ensureMixContentType } = require('./music-mixes/models/ensureMixContentType');

    await Promise.all([
      startRecommendationQueueRecovery(),
      startMusicRecommendationQueueRecovery(),
      ensureMixContentType(),
    ]);

    app.listen(PORT, () => {
      console.log(`Movie server running on http://localhost:${PORT}`);
    });

    // Warm lightweight cold-guest caches gently after boot so the first visitor is fast.
    const warmTimer = setTimeout(() => {
      const { buildGuestHomeFeed } = require('./home-feed/services/guestFeed.service');
      const { rankGuestTrailerFeed } = require('./trailer-home-feed/services/finalRanking.service');
      const { trailerHomeFeedWeights } = require('./trailer-home-feed/config/trailerHomeFeedWeights');
      const { loadTopRatedRanking } = require('./services/topRatedMovies.service');
      const { serveTrillerList } = require('./recommendation-triller/services/serve.service');
      Promise.allSettled([
        buildGuestHomeFeed({ localHistory: [] }),
        rankGuestTrailerFeed({}, { sessionSeed: '0'.repeat(48), limit: trailerHomeFeedWeights.feed.size }),
        loadTopRatedRanking(),
        serveTrillerList({ localHistory: [], videoProgress: [] }),
      ]).catch(() => {});
    }, 3_000);
    if (typeof warmTimer.unref === 'function') warmTimer.unref();

    // Defer heavy background sync/precompute so boot & cold-start requests stay fast.
    const shortsSyncTimer = setTimeout(() => {
      require('./shorts-reco').createShortsRecoModule().startCatalogSync();
    }, RUN_BOOT_PRECOMPUTE ? 0 : 120_000);
    if (typeof shortsSyncTimer.unref === 'function') shortsSyncTimer.unref();

    startTrendingPrecomputeScheduler({
      runImmediately: RUN_BOOT_PRECOMPUTE,
      initialDelayMs: 5_000,
    });
    startMusicTrendingPrecomputeScheduler({
      runImmediately: RUN_BOOT_PRECOMPUTE,
      initialDelayMs: 8_000,
    });

    const { startHomeFeedSchedulers } = require('./home-feed/jobs');
    startHomeFeedSchedulers({
      feed: { runImmediately: RUN_BOOT_PRECOMPUTE, initialDelayMs: 15_000 },
      coOccurrence: { runImmediately: RUN_BOOT_PRECOMPUTE, initialDelayMs: 20_000 },
    });

    const { startMusicHomeFeedSchedulers } = require('./music-home-feed/jobs');
    startMusicHomeFeedSchedulers({
      feed: { runImmediately: RUN_BOOT_PRECOMPUTE, initialDelayMs: 25_000 },
      coListen: { runImmediately: RUN_BOOT_PRECOMPUTE, initialDelayMs: 30_000 },
    });

    const { startAlbumHomeFeedSchedulers } = require('./album-home-feed/jobs');
    startAlbumHomeFeedSchedulers({
      feed: { runImmediately: RUN_BOOT_PRECOMPUTE, initialDelayMs: 55_000 },
      coListen: { runImmediately: RUN_BOOT_PRECOMPUTE, initialDelayMs: 60_000 },
    });

    const { startMusicMixPrecomputeScheduler } = require('./music-mixes/jobs');
    startMusicMixPrecomputeScheduler({
      runImmediately: RUN_BOOT_PRECOMPUTE,
      initialDelayMs: 35_000,
    });

    const {
      startMovieSimilarityPrecomputeScheduler,
    } = require('./movie-similar/jobs');
    startMovieSimilarityPrecomputeScheduler({
      runImmediately: RUN_BOOT_PRECOMPUTE,
      initialDelayMs: 45_000,
    });

    const {
      startMusicSimilarityPrecomputeScheduler,
    } = require('./music-similar/jobs');
    startMusicSimilarityPrecomputeScheduler({
      runImmediately: RUN_BOOT_PRECOMPUTE,
      initialDelayMs: 50_000,
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();
