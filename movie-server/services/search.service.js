/**
 * Search service — selective Mongo load + projection + ranked cache + pagination.
 */

const Movie = require('../models/Movie.model');
const Actor = require('../models/Actor.model');
const Music = require('../models/Music.model');
const Album = require('../models/Album.model');
const Clip = require('../models/Clip.model');
const Concert = require('../models/Concert.model');
const Artist = require('../models/Artist.model');
const User = require('../models/User.model');
const Channel = require('../models/Channel.model');
const Group = require('../groups/models/Group.model');
const {
  rankAllResults,
  paginateRankedResults,
  parseContentType,
  normalizeText,
  DEFAULT_LIMITS,
  SEARCH_SECTIONS,
} = require('../utils/searchAlgorithm');
const {
  MIN_QUERY_LENGTH: IDENTITY_MIN_QUERY_LENGTH,
  normalizeIdentityQuery,
  rankIdentityUsernames,
} = require('../utils/searchIdentity');
const { getContentTypes } = require('../utils/searchContentType');
const { parseMovieSearchFacets } = require('../utils/searchFacets');
const { parseMusicSearchFacets } = require('../utils/searchMusicFacets');
const { parseClipSearchFacets } = require('../utils/searchClipFacets');
const { parseConcertSearchFacets } = require('../utils/searchConcertFacets');
const { parseAlbumSearchFacets } = require('../utils/searchAlbumFacets');
const {
  MOVIE_SEARCH_PROJECTION,
  ACTOR_SEARCH_PROJECTION,
  ARTIST_SEARCH_PROJECTION,
  MUSIC_SEARCH_PROJECTION,
  CLIP_SEARCH_PROJECTION,
  CONCERT_SEARCH_PROJECTION,
  ALBUM_SEARCH_PROJECTION,
  USER_SEARCH_PROJECTION,
  CHANNEL_SEARCH_PROJECTION,
  GROUP_SEARCH_PROJECTION,
} = require('../utils/searchProjections');
const searchCache = require('../utils/searchQueryCache');
const { attachSearchShorts } = require('./searchShortsAttach.service');

const IDENTITY_SECTIONS = ['people', 'channels', 'groups'];
const IDENTITY_LIMITS = {
  people: 8,
  channels: 8,
  groups: 8,
};
const IDENTITY_CANDIDATE_CAP = 100;
const parseCandidateCap = () => {
  const raw = Number(process.env.SEARCH_CANDIDATE_CAP);
  if (Number.isInteger(raw) && raw >= 50 && raw <= 2000) return raw;
  return 500;
};
const SEARCH_CANDIDATE_CAP = parseCandidateCap();
const SEARCH_FALLBACK_CAP = Math.min(250, SEARCH_CANDIDATE_CAP);

const PREFILTER_SYNONYM_GROUPS = [
  ['hind', 'hindi', 'hindiston', 'india', 'indian'],
  ['korea', 'koreya', 'korean', 'koreys', 'janubiy', 'shimoliy'],
  ['tarjima', 'uzbek', 'ozbek'],
  ['qasoskor', 'qasoskorlar', 'vengence', 'revenge'],
];

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** o'/g' apostrofli o'zbekcha so'zlarni MongoDB regex bilan moslash */
const toFlexibleTokenPattern = (token) =>
  escapeRegex(token).replace(/([og])/gi, "$1[''`ʻʼ']?");

const buildSearchRegex = (query) => {
  const normalized = normalizeText(query);
  if (!normalized) return null;
  const rawTokens = normalized.split(/\s+/).filter((t) => t.length >= 2).slice(0, 6);
  if (!rawTokens.length) return null;

  const patterns = new Set();
  for (const token of rawTokens) {
    patterns.add(token);
    if (token.length >= 4) {
      patterns.add(token.slice(0, 3));
      patterns.add(token.slice(-3));
    }
    for (const group of PREFILTER_SYNONYM_GROUPS) {
      if (group.some((g) => g === token || token.includes(g))) {
        for (const alias of group) {
          if (alias.length >= 3) patterns.add(alias);
        }
      }
    }
  }

  const list = [...patterns].filter((p) => p.length >= 2).slice(0, 18);
  if (!list.length) return null;
  return new RegExp(list.map(toFlexibleTokenPattern).join('|'), 'i');
};

const extractActorIdVariants = (actors = []) => {
  const seen = new Set();
  const out = [];
  for (const actor of Array.isArray(actors) ? actors : []) {
    if (actor?.id == null) continue;
    const str = String(actor.id).trim();
    if (!str || seen.has(str)) continue;
    seen.add(str);
    out.push(str);
    const num = Number(str);
    if (Number.isSafeInteger(num) && num > 0 && String(num) === str) {
      out.push(num);
    }
    if (seen.size >= 40) break;
  }
  return out;
};

const extractArtistIds = (artists = []) => {
  const seen = new Set();
  const out = [];
  for (const artist of Array.isArray(artists) ? artists : []) {
    const id = artist?.id != null ? String(artist.id).trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= 40) break;
  }
  return out;
};

/** Tur filtri («kino», «musiqa», «klip») va juda qisqa so'rovda odam/kanal qo'shilmaydi. */
const shouldAttachIdentity = (query) =>
  !parseContentType(query).hasTypeFilter &&
  normalizeIdentityQuery(query).length >= IDENTITY_MIN_QUERY_LENGTH;

const toSearchUser = (user) => ({
  id: String(user?._id || ''),
  username: user?.username || '',
  usernameNormalized: user?.usernameNormalized || '',
  name: user?.name || '',
  avatar: user?.avatar || '',
});

const toSearchChannel = (channel) => ({
  id: channel?.id,
  username: channel?.username || '',
  usernameNormalized: channel?.usernameNormalized || '',
  name: channel?.name || '',
  avatar: channel?.avatar || '',
});

const toSearchGroup = (group) => ({
  id: String(group?._id || ''),
  username: group?.username || '',
  usernameNormalized: group?.usernameNormalized || '',
  name: group?.name || '',
  avatar: group?.avatar || '',
});

const loadIdentityCollections = async (query) => {
  const q = normalizeIdentityQuery(query);
  if (q.length < IDENTITY_MIN_QUERY_LENGTH) {
    return { people: [], channels: [], groups: [] };
  }
  const re = new RegExp(escapeRegex(q), 'i');
  const identityFilter = { $or: [{ usernameNormalized: re }, { username: re }] };
  const [users, channels, groups] = await Promise.all([
    User.find(identityFilter, USER_SEARCH_PROJECTION).limit(IDENTITY_CANDIDATE_CAP).lean(),
    Channel.find(identityFilter, CHANNEL_SEARCH_PROJECTION).limit(IDENTITY_CANDIDATE_CAP).lean(),
    Group.find({ visibility: 'public', ...identityFilter }, GROUP_SEARCH_PROJECTION)
      .limit(IDENTITY_CANDIDATE_CAP)
      .lean(),
  ]);
  return {
    people: (users || []).map(toSearchUser),
    channels: (channels || []).map(toSearchChannel),
    groups: (groups || []).map(toSearchGroup),
  };
};

const attachIdentityRank = async (ranked, query) => {
  const { people, channels, groups } = await loadIdentityCollections(query);
  const peopleRank = rankIdentityUsernames(people, query);
  const channelsRank = rankIdentityUsernames(channels, query);
  const groupsRank = rankIdentityUsernames(groups, query);
  return {
    ...ranked,
    people: peopleRank.items,
    channels: channelsRank.items,
    groups: groupsRank.items,
    identityTopScores: {
      people: peopleRank.topScore,
      channels: channelsRank.topScore,
      groups: groupsRank.topScore,
    },
  };
};

const sliceIdentityList = (list, cursor, limit) => {
  const start = Math.max(0, Number(cursor) || 0);
  const size = Math.max(1, Number(limit) || IDENTITY_LIMITS.people);
  const items = Array.isArray(list) ? list : [];
  const slice = items.slice(start, start + size);
  const next = start + slice.length;
  const hasMore = next < items.length;
  return {
    items: slice,
    hasMore,
    nextCursor: hasMore ? String(next) : null,
    total: items.length,
  };
};

/**
 * Odam va kanal sahifasini mavjud javob yoniga qo'yadi.
 * identityTopScores yo'q bo'lsa javob o'zgarmaydi.
 */
const applyIdentityToPage = (page, ranked, { section = null, cursor = 0, limits = IDENTITY_LIMITS } = {}) => {
  if (!ranked?.identityTopScores) return page;

  const keys = section && IDENTITY_SECTIONS.includes(section) ? [section] : IDENTITY_SECTIONS;
  if (!page.data) page.data = {};
  if (!page.meta) page.meta = {};
  if (!page.meta.sections) page.meta.sections = {};

  for (const key of keys) {
    const sliced = sliceIdentityList(ranked[key], section ? cursor : 0, limits[key]);
    page.data[key] = sliced.items;
    page.meta.sections[key] = {
      hasMore: sliced.hasMore,
      nextCursor: sliced.nextCursor,
      total: sliced.total,
      topScore: ranked.identityTopScores[key] ?? 0,
    };
  }

  if (section && IDENTITY_SECTIONS.includes(section)) {
    for (const other of IDENTITY_SECTIONS) {
      if (other === section) continue;
      page.meta.sections[other] = {
        hasMore: false,
        nextCursor: null,
        total: (ranked[other] || []).length,
        topScore: ranked.identityTopScores[other] ?? 0,
      };
    }
  }

  return page;
};

/**
 * So'rovga qarab qaysi kolleksiyalar kerak.
 */
const resolveNeededScopes = (query, section = null) => {
  if (section && SEARCH_SECTIONS.includes(section)) {
    if (section === 'actors') return { actors: true };
    if (section === 'movies') return { movies: true };
    if (section === 'musicArtists') return { musicArtists: true };
    if (section === 'music') return { music: true, musicArtists: true };
    if (section === 'albums') return { albums: true, musicArtists: true };
    if (section === 'clips') return { clips: true, musicArtists: true };
    if (section === 'concerts') return { concerts: true, musicArtists: true };
  }

  const contentType = parseContentType(query);
  const types = getContentTypes(contentType);

  if (contentType.hasTypeFilter && types.length) {
    const scopes = {};

    if (contentType.isPureTypeSearch) {
      for (const t of types) {
        if (t === 'movie') scopes.movies = true;
        if (t === 'music') scopes.music = true;
        if (t === 'clip') scopes.clips = true;
        if (t === 'concert') scopes.concerts = true;
        if (t === 'album') scopes.albums = true;
      }
      return scopes;
    }

    for (const t of types) {
      if (t === 'movie') {
        const movieFacets = parseMovieSearchFacets(query);
        scopes.movies = true;
        if ((movieFacets.titleTokens || []).length > 0) scopes.actors = true;
      }
      if (t === 'music') {
        scopes.music = true;
        scopes.musicArtists = true;
      }
      if (t === 'clip') {
        scopes.clips = true;
        scopes.musicArtists = true;
      }
      if (t === 'concert') {
        scopes.concerts = true;
        scopes.musicArtists = true;
      }
      if (t === 'album') {
        scopes.albums = true;
        scopes.musicArtists = true;
      }
    }
    return scopes;
  }

  // Umumiy qidiruv — barcha scope
  return {
    actors: true,
    movies: true,
    music: true,
    albums: true,
    clips: true,
    concerts: true,
    musicArtists: true,
  };
};

const queryWithBoundedFallback = async (Model, filter, projection, sort = { id: -1 }, allowFallback = true) => {
  const primary = await Model.find(filter, projection)
    .sort(sort)
    .limit(SEARCH_CANDIDATE_CAP)
    .lean();
  if (primary.length >= 5 || !allowFallback || Object.keys(filter).length === 0) {
    return primary;
  }
  const fallback = await Model.find({}, projection)
    .sort(sort)
    .limit(SEARCH_FALLBACK_CAP)
    .lean();
  if (!primary.length) return fallback;
  const seen = new Set(primary.map((item) => String(item?.id ?? '')));
  const merged = [...primary];
  for (const doc of fallback) {
    const key = String(doc?.id ?? '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(doc);
    if (merged.length >= SEARCH_CANDIDATE_CAP) break;
  }
  return merged;
};

const buildMovieFilter = (re, facets, matchedActorIds) => {
  const facetAnd = [];
  if (facets?.countries?.length) {
    facetAnd.push({ filterCountry: { $in: facets.countries } });
  }
  if (facets?.genres?.length) {
    facetAnd.push({ filterGenre: { $in: facets.genres } });
  }
  if (facets?.yearMode === 'exact' && facets?.yearTarget != null) {
    facetAnd.push({ 'specs.year': facets.yearTarget });
  }

  const remainingRe = facets?.remainingQuery ? buildSearchRegex(facets.remainingQuery) : null;
  if (facetAnd.length > 0) {
    if (remainingRe || matchedActorIds.length) {
      const textOr = [];
      if (remainingRe) textOr.push({ 'title.uz': remainingRe }, { 'title.ru': remainingRe });
      if (matchedActorIds.length) textOr.push({ actors: { $in: matchedActorIds } });
      return { $and: [...facetAnd, { $or: textOr }] };
    }
    return facetAnd.length === 1 ? facetAnd[0] : { $and: facetAnd };
  }

  const orClauses = [];
  if (re) {
    orClauses.push(
      { 'title.uz': re },
      { 'title.ru': re },
      { filterGenre: re },
      { filterCountry: re }
    );
  }
  if (matchedActorIds.length) {
    orClauses.push({ actors: { $in: matchedActorIds } });
  }
  return orClauses.length ? { $or: orClauses } : {};
};

const buildMediaFilter = (re, facets, matchedArtistIds, extraFields = []) => {
  const facetAnd = [];
  if (facets?.countries?.length) {
    facetAnd.push({ country: { $in: facets.countries } });
  }
  if (facets?.genres?.length) {
    facetAnd.push({ genre: { $in: facets.genres } });
  }
  if (facets?.yearMode === 'exact' && facets?.yearTarget != null) {
    facetAnd.push({ year: { $in: [facets.yearTarget, String(facets.yearTarget)] } });
  }

  const remainingRe = facets?.remainingQuery ? buildSearchRegex(facets.remainingQuery) : null;
  if (facetAnd.length > 0) {
    if (remainingRe || matchedArtistIds.length) {
      const textOr = [];
      if (remainingRe) {
        textOr.push(
          { title: remainingRe },
          { 'title.uz': remainingRe },
          { 'title.ru': remainingRe },
          { artist: remainingRe },
          ...extraFields.map((field) => ({ [field]: remainingRe }))
        );
      }
      if (matchedArtistIds.length) textOr.push({ artistId: { $in: matchedArtistIds } });
      return { $and: [...facetAnd, { $or: textOr }] };
    }
    return facetAnd.length === 1 ? facetAnd[0] : { $and: facetAnd };
  }

  const orClauses = [];
  if (re) {
    orClauses.push(
      { title: re },
      { 'title.uz': re },
      { 'title.ru': re },
      { artist: re },
      { genre: re },
      { country: re },
      ...extraFields.map((field) => ({ [field]: re }))
    );
  }
  if (matchedArtistIds.length) {
    orClauses.push({ artistId: { $in: matchedArtistIds } });
  }
  return orClauses.length ? { $or: orClauses } : {};
};

const loadCollections = async (scopes = {}, query = '') => {
  const re = buildSearchRegex(query);
  const collections = {
    actors: [],
    movies: [],
    music: [],
    albums: [],
    clips: [],
    concerts: [],
    musicArtists: [],
  };

  // 1-bosqich: aktyorlar va ijrochilarni oldin yuklaymiz — ularning id lari kino/musiqa pre-filteriga kiradi.
  const entityTasks = [];
  const entityKeys = [];
  if (scopes.actors) {
    entityKeys.push('actors');
    const actorFilter = re
      ? { $or: [{ 'name.uz': re }, { 'name.ru': re }, { 'bio.text.uz': re }, { 'bio.text.ru': re }] }
      : {};
    entityTasks.push(queryWithBoundedFallback(Actor, actorFilter, ACTOR_SEARCH_PROJECTION));
  }
  if (scopes.musicArtists) {
    entityKeys.push('musicArtists');
    const artistFilter = re
      ? { $or: [{ name: re }, { 'name.uz': re }, { 'name.ru': re }] }
      : {};
    entityTasks.push(queryWithBoundedFallback(Artist, artistFilter, ARTIST_SEARCH_PROJECTION));
  }
  if (entityTasks.length) {
    const loadedEntities = await Promise.all(entityTasks);
    entityKeys.forEach((key, index) => {
      collections[key] = loadedEntities[index] || [];
    });
  }

  const matchedActorIds = extractActorIdVariants(collections.actors);
  const matchedArtistIds = extractArtistIds(collections.musicArtists);

  // 2-bosqich: katalog bo'limlarini parallel va chegaralangan (10k+ safe) pre-filter bilan yuklash.
  const tasks = [];
  const keys = [];

  if (scopes.movies) {
    keys.push('movies');
    const movieFacets = query ? parseMovieSearchFacets(query) : null;
    const isRecentYear = movieFacets?.yearMode === 'recent';
    const movieSort = isRecentYear ? { 'specs.year': -1, id: -1 } : { id: -1 };
    const movieFilter = isRecentYear && !movieFacets?.remainingQuery && !movieFacets?.countries?.length && !movieFacets?.genres?.length
      ? {}
      : buildMovieFilter(re, movieFacets, matchedActorIds);
    const hasStrictFacet = Boolean(movieFacets?.countries?.length || movieFacets?.genres?.length || movieFacets?.yearMode === 'exact');
    tasks.push(queryWithBoundedFallback(Movie, movieFilter, MOVIE_SEARCH_PROJECTION, movieSort, !hasStrictFacet));
  }
  if (scopes.music) {
    keys.push('music');
    const musicFacets = query ? parseMusicSearchFacets(query) : null;
    const isRecentYear = musicFacets?.yearMode === 'recent';
    const musicSort = isRecentYear ? { year: -1, id: -1 } : { id: -1 };
    const musicFilter = isRecentYear && !musicFacets?.remainingQuery && !musicFacets?.countries?.length && !musicFacets?.genres?.length
      ? {}
      : buildMediaFilter(re, musicFacets, matchedArtistIds);
    const hasStrictFacet = Boolean(musicFacets?.countries?.length || musicFacets?.genres?.length || musicFacets?.yearMode === 'exact');
    tasks.push(queryWithBoundedFallback(Music, musicFilter, MUSIC_SEARCH_PROJECTION, musicSort, !hasStrictFacet));
  }
  if (scopes.albums) {
    keys.push('albums');
    const albumFacets = query ? parseAlbumSearchFacets(query) : null;
    const isRecentYear = albumFacets?.yearMode === 'recent';
    const albumSort = isRecentYear ? { year: -1, id: -1 } : { id: -1 };
    const albumFilter = isRecentYear && !albumFacets?.remainingQuery && !albumFacets?.countries?.length && !albumFacets?.genres?.length
      ? {}
      : buildMediaFilter(re, albumFacets, matchedArtistIds, ['songs.title', 'songs.artist']);
    const hasStrictFacet = Boolean(albumFacets?.countries?.length || albumFacets?.genres?.length || albumFacets?.yearMode === 'exact');
    tasks.push(queryWithBoundedFallback(Album, albumFilter, ALBUM_SEARCH_PROJECTION, albumSort, !hasStrictFacet));
  }
  if (scopes.clips) {
    keys.push('clips');
    const clipFacets = query ? parseClipSearchFacets(query) : null;
    const isRecentYear = clipFacets?.yearMode === 'recent';
    const clipSort = isRecentYear ? { year: -1, id: -1 } : { id: -1 };
    const clipFilter = isRecentYear && !clipFacets?.remainingQuery && !clipFacets?.countries?.length && !clipFacets?.genres?.length
      ? {}
      : buildMediaFilter(re, clipFacets, matchedArtistIds);
    const hasStrictFacet = Boolean(clipFacets?.countries?.length || clipFacets?.genres?.length || clipFacets?.yearMode === 'exact');
    tasks.push(queryWithBoundedFallback(Clip, clipFilter, CLIP_SEARCH_PROJECTION, clipSort, !hasStrictFacet));
  }
  if (scopes.concerts) {
    keys.push('concerts');
    const concertFacets = query ? parseConcertSearchFacets(query) : null;
    const isRecentYear = concertFacets?.yearMode === 'recent';
    const concertSort = isRecentYear ? { year: -1, id: -1 } : { id: -1 };
    const concertFilter = isRecentYear && !concertFacets?.remainingQuery && !concertFacets?.countries?.length && !concertFacets?.genres?.length
      ? {}
      : buildMediaFilter(re, concertFacets, matchedArtistIds);
    const hasStrictFacet = Boolean(concertFacets?.countries?.length || concertFacets?.genres?.length || concertFacets?.yearMode === 'exact');
    tasks.push(queryWithBoundedFallback(Concert, concertFilter, CONCERT_SEARCH_PROJECTION, concertSort, !hasStrictFacet));
  }

  const loaded = await Promise.all(tasks);
  keys.forEach((key, index) => {
    collections[key] = loaded[index] || [];
  });

  return collections;
};

/**
 * Rank bir marta → cache → keyin faqat cursor slice.
 * Scroll (section+cursor) qayta Mongo load / rank qilmaydi (cache hit).
 * Year facet (`yangi` / `2024`) ham shu yo'lda — og'irlik qo'shilmaydi.
 */
const getRankedCached = async (query, lang) => {
  const q = normalizeText(query);
  const cacheKey = searchCache.makeKey(['search', 'rank', lang, q]);
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const scopes = resolveNeededScopes(query);
  const collections = await loadCollections(scopes, query);
  let ranked = rankAllResults(query, collections);
  if (shouldAttachIdentity(query)) {
    ranked = await attachIdentityRank(ranked, query);
  }
  searchCache.set(cacheKey, ranked);
  return ranked;
};

const CHANNEL_TYPES = new Set(['all', 'movies', 'videos', 'shorts', 'playlists', 'posts']);

const emptyChannelCollections = () => ({
  actors: [],
  movies: [],
  music: [],
  albums: [],
  clips: [],
  concerts: [],
  musicArtists: [],
});

/**
 * Kanal qidiruvi — shu rankAllResults. Kolleksiya oldindan channelId bo'yicha kesiladi.
 * Navbar keshiga va umumiy rank yo'liga yozilmaydi.
 */
const searchChannel = async (query, _contentLang, options) => {
  const channelId = String(options.channelId || '').trim();
  const channelType = CHANNEL_TYPES.has(options.channelType) ? options.channelType : 'all';
  const wantMovies = channelType === 'all' || channelType === 'movies';
  const wantMusic = channelType === 'all';
  const wantShorts = channelType === 'all' || channelType === 'shorts';
  const rankParents = channelType === 'shorts';
  const loadMovies = wantMovies || rankParents;
  const loadMusic = wantMusic || rankParents;
  const loadClips = wantMusic || rankParents;
  const loadConcerts = wantMusic || rankParents;
  const hasCatalog = loadMovies || loadMusic || loadClips || loadConcerts;

  const [movies, music, clips, concerts] = hasCatalog
    ? await Promise.all([
      loadMovies ? Movie.find({ channelId }, MOVIE_SEARCH_PROJECTION).sort({ id: -1 }).limit(SEARCH_CANDIDATE_CAP).lean() : [],
      loadMusic ? Music.find({ channelId }, MUSIC_SEARCH_PROJECTION).sort({ id: -1 }).limit(SEARCH_CANDIDATE_CAP).lean() : [],
      loadClips ? Clip.find({ channelId }, CLIP_SEARCH_PROJECTION).sort({ id: -1 }).limit(SEARCH_CANDIDATE_CAP).lean() : [],
      loadConcerts ? Concert.find({ channelId }, CONCERT_SEARCH_PROJECTION).sort({ id: -1 }).limit(SEARCH_CANDIDATE_CAP).lean() : [],
    ])
    : [[], [], [], []];

  const ranked = rankAllResults(query, {
    ...emptyChannelCollections(),
    movies,
    music,
    clips,
    concerts,
  });
  const page = paginateRankedResults(ranked, {
    section: null,
    cursor: 0,
    limits: DEFAULT_LIMITS,
  });

  if (!wantMovies) page.data.movies = [];
  if (!wantMusic) {
    page.data.music = [];
    page.data.clips = [];
    page.data.concerts = [];
    page.data.albums = [];
  }

  page.data.shorts = wantShorts ? await attachSearchShorts(query, ranked, channelId) : [];
  return page;
};

/**
 * @param {string} query
 * @param {string} contentLang
 * @param {{ section?: string|null, cursor?: number|string, limit?: number, channelId?: string|null, channelType?: string|null }} options
 */
const searchAll = async (query, contentLang = 'uz', options = {}) => {
  const channelId = String(options.channelId || '').trim();
  if (channelId) {
    return searchChannel(query, contentLang, { ...options, channelId });
  }

  const cursor = Math.max(0, Number(options.cursor) || 0);
  const pageLimit = options.limit != null ? Math.max(1, Math.min(40, Number(options.limit))) : null;

  const ranked = await getRankedCached(query, contentLang);
  const identitySection = IDENTITY_SECTIONS.includes(options.section) && ranked.identityTopScores
    ? options.section
    : null;
  const section = !identitySection && options.section && SEARCH_SECTIONS.includes(options.section)
    ? options.section
    : null;

  const limits = { ...DEFAULT_LIMITS, ...IDENTITY_LIMITS };
  if (pageLimit != null) {
    for (const key of [...SEARCH_SECTIONS, ...IDENTITY_SECTIONS]) {
      limits[key] = pageLimit;
    }
  }

  // Katalog bo'limi: odam/kanal qo'shilmaydi, eski sahifa shakli qoladi.
  if (section) {
    return paginateRankedResults(ranked, {
      section,
      cursor,
      limits,
    });
  }

  if (identitySection) {
    const identityPage = paginateRankedResults(ranked, {
      section: identitySection,
      cursor: 0,
      limits,
    });
    return applyIdentityToPage(identityPage, ranked, {
      section: identitySection,
      cursor,
      limits,
    });
  }

  const page = paginateRankedResults(ranked, {
    section: null,
    cursor: 0,
    limits,
  });
  page.data.shorts = await attachSearchShorts(query, ranked);
  return applyIdentityToPage(page, ranked, { section: null, cursor: 0, limits });
};

module.exports = {
  searchAll,
  resolveNeededScopes,
  loadCollections,
  shouldAttachIdentity,
  applyIdentityToPage,
  DEFAULT_LIMITS,
  SEARCH_SECTIONS,
};
