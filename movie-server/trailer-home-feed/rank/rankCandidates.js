'use strict';
const { sourceTypes, trailerHomeFeedWeights } = require('../config/trailerHomeFeedWeights');
const { validateCandidateContext } = require('../candidates/buildCandidatePools');
const { createTieBreaker } = require('../candidates/channelPool');
const { tokens } = require('../taste/dimensions');
const { sourceSharesForProfile, availableShares } = require('./sourceShares');

const diversityTokensOf = (item, cache) => {
  let cached = cache.get(item);
  if (!cached) {
    cached = {
      genre: tokens(item.filterGenre),
      country: tokens(item.filterCountry),
      actor: tokens(item.actors),
    };
    cache.set(item, cached);
  }
  return cached;
};

const buildWindowState = (history, config, tokenCache) => {
  const historySize = Math.max(0, config.windowSize - 1);
  const window = historySize ? history.slice(-historySize) : [];
  const channelCounts = new Map();
  const movieCounts = new Map();
  const dimensionCounts = {
    genre: new Map(),
    country: new Map(),
    actor: new Map(),
  };

  for (const row of window) {
    const ch = row.channelId || null;
    channelCounts.set(ch, (channelCounts.get(ch) || 0) + 1);
    movieCounts.set(row.movieId, (movieCounts.get(row.movieId) || 0) + 1);
    const dims = diversityTokensOf(row, tokenCache);
    for (const name of ['genre', 'country', 'actor']) {
      const map = dimensionCounts[name];
      for (const val of dims[name]) {
        map.set(val, (map.get(val) || 0) + 1);
      }
    }
  }

  return {
    hasHistory: history.length > 0,
    lastChannel: history.length ? (history[history.length - 1].channelId || null) : null,
    channelCounts,
    movieCounts,
    dimensionCounts,
  };
};

const violationsForWindow = (item, windowState, config, tokenCache) => {
  const result = [];
  const channel = item.channelId || null;
  if (config.avoidAdjacentSameChannel && windowState.hasHistory && windowState.lastChannel === channel) {
    result.push('adjacentChannel');
  }
  if ((windowState.channelCounts.get(channel) || 0) >= config.maxPerChannelInWindow) {
    result.push('channel');
  }
  if ((windowState.movieCounts.get(item.movieId) || 0) >= config.maxPerMovieInWindow) {
    result.push('movie');
  }
  const values = diversityTokensOf(item, tokenCache);
  for (const [name, limit] of [
    ['genre', config.maxPerGenreInWindow],
    ['country', config.maxPerCountryInWindow],
    ['actor', config.maxPerActorInWindow],
  ]) {
    const counts = windowState.dimensionCounts[name];
    if (values[name].some((value) => (counts.get(value) || 0) >= limit)) {
      result.push(name);
    }
  }
  return result;
};

/** Deterministic quota/constraint ranking, not a running additive interest counter. */
const rankTrailerCandidates = ({ candidateSnapshot, profile = null, repetitionState = {}, sessionSeed,
  nowMs = Date.now(), limit = trailerHomeFeedWeights.feed.size, previousItems = [] }) => {
  validateCandidateContext({ sessionSeed, nowMs });
  const config = trailerHomeFeedWeights;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > config.feed.size) throw new TypeError('Invalid trailer feed size');
  if (!Array.isArray(candidateSnapshot?.candidates)) throw new TypeError('Candidate snapshot required');
  const tie = createTieBreaker(sessionSeed);
  const excluded = new Set([...(profile?.excludedTrailerKeys || []), ...(repetitionState.hardExcludedKeys || [])]);
  const canonical = new Map();
  for (const row of candidateSnapshot.candidates) {
    if (!row || row.key !== `${row.movieId}-${row.trailerId}` || !Number.isSafeInteger(row.movieId) || row.movieId <= 0
      || !Number.isSafeInteger(row.trailerId) || row.trailerId <= 0 || excluded.has(row.key) || canonical.has(row.key)) continue;
    canonical.set(row.key, { ...row, channelId: row.channelId || null });
  }
  const impressions = new Map((repetitionState.impressions || []).filter((row) => Number.isSafeInteger(row.count) && row.count >= 0).map((row) => [row.key, row.count]));
  const penalty = (key) => {
    const count = impressions.get(key) || 0;
    return Math.min(1, count / config.repetition.maxImpressionsPerViewerTrailer) * config.repetition.repeatedImpressionPenalty;
  };
  const pools = {};
  for (const source of sourceTypes) {
    const seen = new Set();
    pools[source] = (candidateSnapshot.pools?.[source] || []).flatMap((entry, index) => {
      if (!entry || !canonical.has(entry.key) || seen.has(entry.key) || !Number.isFinite(entry.score) || entry.score < 0 || entry.score > 1) return [];
      if (source === 'personal' && !profile?.hasPersonalTaste) return [];
      seen.add(entry.key);
      return [{ ...entry, index, penalty: penalty(entry.key), effectiveScore: entry.score * (1 - penalty(entry.key)) }];
    }).sort((a, b) => b.effectiveScore - a.effectiveScore || a.penalty - b.penalty || a.index - b.index);
  }
  const requested = sourceSharesForProfile(profile);
  const initialAvailability = Object.fromEntries(sourceTypes.map((source) => [source, pools[source].length > 0]));
  const targetShares = availableShares(requested.shares, initialAvailability);
  const selected = [];
  const picked = new Set();
  const sourceCounts = Object.fromEntries(sourceTypes.map((source) => [source, 0]));
  const relaxations = Object.fromEntries(config.diversity.relaxationOrder.map((name) => [name, 0]));
  const tokenCache = new WeakMap();
  const history = [...previousItems];
  while (selected.length < limit) {
    const windowState = buildWindowState(history, config.diversity, tokenCache);
    const slotViolations = new Map();
    const getViolations = (key) => {
      let list = slotViolations.get(key);
      if (!list) {
        list = violationsForWindow(canonical.get(key), windowState, config.diversity, tokenCache);
        slotViolations.set(key, list);
      }
      return list;
    };
    const relaxed = new Set();
    let choices = null;
    for (let level = 0; level <= config.diversity.relaxationOrder.length; level += 1) {
      const valid = {};
      for (const source of sourceTypes) {
        valid[source] = pools[source].find((row) => !picked.has(row.key)
          && getViolations(row.key).every((name) => relaxed.has(name)));
      }
      if (sourceTypes.some((source) => valid[source])) { choices = valid; break; }
      if (level < config.diversity.relaxationOrder.length) relaxed.add(config.diversity.relaxationOrder[level]);
    }
    if (!choices) break;
    const shares = availableShares(requested.shares, Object.fromEntries(sourceTypes.map((source) => [source, Boolean(choices[source])])));
    const available = sourceTypes.filter((source) => choices[source]);
    available.sort((a, b) => {
      const deficitA = shares[a] * (selected.length + 1) - sourceCounts[a];
      const deficitB = shares[b] * (selected.length + 1) - sourceCounts[b];
      return deficitB - deficitA || tie(`slot:${selected.length}`, a).localeCompare(tie(`slot:${selected.length}`, b));
    });
    const source = available[0];
    const row = choices[source];
    const item = canonical.get(row.key);
    const relaxedConstraints = getViolations(row.key);
    relaxedConstraints.forEach((name) => { relaxations[name] += 1; });
    const entry = { ...item, position: selected.length + 1, assignedSource: source,
      sourceScore: row.score, effectiveSourceScore: row.effectiveScore, relaxedConstraints };
    selected.push(entry);
    history.push(entry);
    picked.add(row.key);
    sourceCounts[source] += 1;
  }
  return {
    generatedAt: new Date(nowMs).toISOString(), items: selected,
    experience: requested.experience, requestedShares: requested.shares, targetShares, sourceCounts,
    realizedShares: Object.fromEntries(sourceTypes.map((source) => [source, selected.length ? sourceCounts[source] / selected.length : 0])),
    relaxations, eligibleCandidates: canonical.size, returned: selected.length,
  };
};

module.exports = { rankTrailerCandidates };
