'use strict';
const { buildCandidatePools, validateCandidateContext } = require('../candidates/buildCandidatePools');

const createCandidateService = ({ readCatalog, readProfile, readTrending, readExposure }) => ({
  async collect({ sessionSeed, nowMs = Date.now(), excludeKeys = [] } = {}) {
    validateCandidateContext({ sessionSeed, nowMs });
    const catalog = await readCatalog();
    const context = { catalog, nowMs };
    const [profile, trendSnapshot, exposureSnapshot] = await Promise.all([
      readProfile(context), readTrending(context), readExposure ? readExposure(context) : null,
    ]);
    return buildCandidatePools({ catalog, profile, trendSnapshot, exposureSnapshot, sessionSeed, nowMs, excludeKeys });
  },
});

const SNAPSHOT_TTL_MS = 2 * 60 * 1000;
const SNAPSHOT_STALE_MS = 14 * 60 * 1000;
const snapshotCache = new Map();
const snapshotInflight = new Map();

const refreshSnapshot = (key, fn) => {
  if (snapshotInflight.has(key)) return snapshotInflight.get(key);
  const pending = Promise.resolve().then(fn).then((value) => {
    const now = Date.now();
    snapshotCache.set(key, {
      value,
      expiresAt: now + SNAPSHOT_TTL_MS,
      staleUntil: now + SNAPSHOT_STALE_MS,
    });
    return value;
  }).finally(() => {
    snapshotInflight.delete(key);
  });
  snapshotInflight.set(key, pending);
  return pending;
};

const cachedRead = (key, fn) => {
  const now = Date.now();
  const hit = snapshotCache.get(key);
  if (hit && now < hit.staleUntil) {
    if (now >= hit.expiresAt) {
      refreshSnapshot(key, fn).catch(() => {});
    }
    return Promise.resolve(hit.value);
  }
  return refreshSnapshot(key, fn);
};

const createDefaultCandidateService = (readProfile) => {
  const { readBoundedTrailerCatalog } = require('../repositories/trailerCatalog.read');
  const { computeTrailerTrending } = require('./trending.service');
  const { createExposureReader } = require('../repositories/trailerExposure.read');
  const readExposure = createExposureReader({ actionModel: require('../models/TrailerSignalAction.model') });
  return createCandidateService({
    readCatalog: () => cachedRead('catalog', readBoundedTrailerCatalog),
    readProfile,
    readTrending: ({ nowMs }) => cachedRead('trending', () => computeTrailerTrending({ nowMs })),
    readExposure: (context) => cachedRead('exposure', () => readExposure(context)),
  });
};

const collectAccountTrailerCandidates = async (userId, options) => {
  if (!userId) throw new TypeError('Account identity is required');
  const { accountPersonalTaste } = require('./personalTaste.service');
  return createDefaultCandidateService(({ nowMs }) => accountPersonalTaste(userId, { nowMs })).collect(options);
};
const collectGuestTrailerCandidates = async (history, options) => {
  const { guestPersonalTaste } = require('./personalTaste.service');
  return createDefaultCandidateService(({ nowMs }) => guestPersonalTaste(history, { nowMs })).collect(options);
};

module.exports = { cachedRead, createCandidateService, createDefaultCandidateService, collectAccountTrailerCandidates, collectGuestTrailerCandidates };
