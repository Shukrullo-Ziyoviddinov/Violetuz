const crypto = require('crypto');
const Movie = require('../models/Movie.model');
const { badRequest, notFound, createHttpError } = require('../utils/errors');

const LANGUAGES = ['uz', 'ru'];
const episodesOf = (season) => Array.isArray(season?.episodes) ? season.episodes : [];
const hasEpisodeLanguage = (episode, lang) => {
  const src = episode?.[lang];
  return typeof src === 'string' && src.trim() !== '' && src.trim() !== 'none';
};

function normalizeSeasons(seasons) {
  const byNumber = new Map();
  for (const season of Array.isArray(seasons) ? seasons : []) {
    if (season?.seasonNumber == null || season.seasonNumber === '') continue;
    const seasonNumber = Number(season.seasonNumber);
    if (!Number.isSafeInteger(seasonNumber)) continue;
    const existing = byNumber.get(seasonNumber);
    if (existing) {
      existing.episodes.push(...episodesOf(season));
    } else {
      byNumber.set(seasonNumber, { seasonNumber, title: season.title, episodes: [...episodesOf(season)] });
    }
  }
  return [...byNumber.values()];
}

function summarizeMovieSeasons(seasons) {
  return normalizeSeasons(seasons).map((season) => ({
    seasonNumber: season.seasonNumber,
    title: season.title,
    episodeCounts: Object.fromEntries(LANGUAGES.map((lang) => [
      lang, episodesOf(season).filter((episode) => hasEpisodeLanguage(episode, lang)).length,
    ])),
  })).filter(({ episodeCounts }) => LANGUAGES.some((lang) => episodeCounts[lang] > 0));
}

async function getMovieEpisodeWindow(movieId, { season, lang, offset, limit, version }) {
  const seasonNumber = Number(season);
  const start = Number(offset);
  const size = Number(limit);
  if (season == null || season === '' || !Number.isSafeInteger(seasonNumber) || !LANGUAGES.includes(lang) ||
      !Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(size) || size < 1 || size > 50) {
    throw badRequest('Invalid episode window');
  }
  const movie = await Movie.findOne({ id: Number(movieId) }, { _id: 0, seasons: 1 }).lean();
  if (!movie) throw notFound(`Movie not found: ${movieId}`);

  const seasons = normalizeSeasons(movie.seasons)
    .sort((a, b) => (a.seasonNumber ?? 0) - (b.seasonNumber ?? 0));
  let episodeNumber = 0;
  const ranked = [];
  for (const item of seasons) {
    for (const episode of episodesOf(item)) {
      if (!hasEpisodeLanguage(episode, lang)) continue;
      episodeNumber += 1;
      if (item.seasonNumber === seasonNumber) {
        ranked.push({ episodeNumber, videoSrc: episode[lang] });
      }
    }
  }

  const currentVersion = crypto.createHash('sha256').update(JSON.stringify(ranked)).digest('hex');
  if (version && version !== currentVersion) throw createHttpError(409, 'Movie episodes changed');
  const items = ranked.slice(start, start + size);
  const nextOffset = start + items.length;
  return { items, total: ranked.length, nextOffset, hasMore: nextOffset < ranked.length, version: currentVersion };
}

module.exports = { summarizeMovieSeasons, getMovieEpisodeWindow };
