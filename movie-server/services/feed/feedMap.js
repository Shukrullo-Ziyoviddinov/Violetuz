const { pickLocalized, sortAt } = require('./feedQueries');

const FALLBACK_IMG = '/img/movie1.jpg';

const toFeedItem = ({
  type,
  catalogId,
  ownerType,
  ownerId,
  ownerName,
  ownerImage,
  title,
  cover,
  extra = {},
  doc,
}) => ({
  id: `${type}:${catalogId}:${ownerType}:${ownerId}`,
  type,
  catalogId,
  sortAt: sortAt(doc),
  sortKey: sortAt(doc),
  ownerType,
  ownerId,
  title: title || '',
  cover: cover || FALLBACK_IMG,
  ...(ownerType === 'channel'
    ? {
        channelId: ownerId,
        channelName: ownerName,
        channelImage: ownerImage || FALLBACK_IMG,
      }
    : ownerType === 'actor'
      ? { actorId: ownerId, actorName: ownerName, actorImage: ownerImage || FALLBACK_IMG }
      : {
          artistId: ownerId,
          artistName: ownerName,
          artistImage: ownerImage || FALLBACK_IMG,
        }),
  ...extra,
});

const channelFields = (doc, channel) => ({
  channelId: channel?.id || String(doc?.channelId || '').trim(),
  channelName: channel?.name || '',
  channelImage: channel?.avatar || '',
});

const buildMovieMetaText = (doc) => {
  const year = doc?.specs?.year ?? doc?.year ?? null;
  const countriesRaw = doc?.specs?.countries;
  let countries = '';
  if (Array.isArray(countriesRaw)) {
    countries = countriesRaw.filter(Boolean).join(', ');
  } else if (typeof countriesRaw === 'string') {
    countries = countriesRaw.trim();
  }
  if (!countries && doc?.filterCountry) {
    countries = String(doc.filterCountry).trim();
  }

  const metaParts = [];
  if (year != null && year !== '') metaParts.push(`${year}-yil`);
  if (countries) metaParts.push(countries);
  return metaParts.join(' ');
};

const mapMovie = (doc, channel) => {
  const metaText = buildMovieMetaText(doc);

  return toFeedItem({
    type: 'movie',
    catalogId: doc.id,
    ownerType: 'channel',
    ownerId: channel.id,
    ownerName: channel.name || 'Kanal',
    ownerImage: channel.avatar,
    title: pickLocalized(doc.title) || 'Movie',
    cover: pickLocalized(doc.homeImg),
    extra: {
      movieId: doc.id,
      like: doc.like,
      dislike: doc.dislike,
      createdAt: doc.createdAt || null,
      year: doc?.specs?.year ?? doc?.year ?? null,
      countries: Array.isArray(doc?.specs?.countries)
        ? doc.specs.countries.filter(Boolean)
        : [],
      filterCountry: doc?.filterCountry || '',
      metaText,
    },
    doc,
  });
};

const mapMusic = (doc, artist, channel) =>
  toFeedItem({
    type: 'music',
    catalogId: doc.id,
    ownerType: 'artist',
    ownerId: artist.id,
    ownerName: artist.name || 'Music artist',
    ownerImage: artist.imgArtist || artist.img,
    title: doc.title || 'Music',
    cover: doc.img,
    extra: {
      trackId: doc.id,
      trackTitle: doc.title || 'Music',
      audio: doc.audio || '',
      ...channelFields(doc, channel),
    },
    doc,
  });

const mapClipOrConcert = (doc, artist, type, channel) =>
  toFeedItem({
    type,
    catalogId: doc.id,
    ownerType: 'artist',
    ownerId: artist.id,
    ownerName: artist.name || 'Music artist',
    ownerImage: artist.imgArtist || artist.img,
    title: doc.title || (type === 'konsert' ? 'Konsert' : 'Klip'),
    cover: doc.img,
    extra: {
      videoId: doc.id,
      wishlistType: type,
      videoKind: type === 'konsert' ? 'Konsert' : 'Klip',
      like: doc.like,
      dislike: doc.dislike,
      route: `/music/video/${doc.id}`,
      createdAt: doc.createdAt || null,
      ...channelFields(doc, channel),
    },
    doc,
  });

const mapMovieShort = (doc, actor, channel) => {
  const useChannel = Boolean(channel?.id);
  const ownerId = useChannel ? channel.id : actor?.id;
  if (!doc || doc.id == null || ownerId == null) return null;
  const videoUrl = pickLocalized(doc.video);
  return toFeedItem({
    type: 'movieShorts',
    catalogId: doc.id,
    ownerType: useChannel ? 'channel' : 'actor',
    ownerId,
    ownerName: useChannel
      ? channel.name || 'Kanal'
      : pickLocalized(actor?.name) || 'Movie actor',
    ownerImage: useChannel ? channel.avatar : actor?.image,
    title: pickLocalized(doc.description) || 'Shorts',
    cover: videoUrl || FALLBACK_IMG,
    extra: {
      shortsId: doc.id,
      videoId: doc.id,
      movieId: doc.movieId ?? null,
      videoUrl,
      videoKind: 'Shorts',
      wishlistType: 'movieShorts',
      route: `/shorts?shortId=${doc.id}&shortsType=movieShorts&fromFeed=1`,
      createdAt: doc.createdAt || null,
      ...channelFields(doc, channel),
    },
    doc,
  });
};

const mapPost = (doc, channel) => {
  if (!doc || doc.id == null || !channel?.id) return null;
  const media = Array.isArray(doc?.media) ? doc.media.filter((item) => item?.url) : [];
  const first = media[0] || null;
  const cover =
    first?.type === 'video' ? first.thumbnail || first.url : first?.url || '';
  const createdAt = doc?.createdAt ? new Date(doc.createdAt).getTime() : 0;

  return toFeedItem({
    type: 'post',
    catalogId: doc.id,
    ownerType: 'channel',
    ownerId: channel.id,
    ownerName: channel.name || 'Kanal',
    ownerImage: channel.avatar,
    title: pickLocalized(doc.text) || 'Post',
    cover,
    extra: {
      postId: doc.id,
      text: doc.text || { uz: '', ru: '' },
      media,
      likes: doc.likes || 0,
      dislikes: doc.dislikes || 0,
      commentsCount: doc.commentsCount || 0,
      views: doc.views || 0,
      createdAt: doc.createdAt || null,
      sortAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : sortAt(doc),
      ...channelFields(doc, channel),
    },
    doc,
  });
};

const mapMusicShort = (doc, artist, channel) => {
  const useChannel = Boolean(channel?.id);
  const ownerId = useChannel ? channel.id : artist?.id;
  if (!doc || doc.id == null || ownerId == null) return null;
  const videoUrl = pickLocalized(doc.video);
  return toFeedItem({
    type: 'musicshorts',
    catalogId: doc.id,
    ownerType: useChannel ? 'channel' : 'artist',
    ownerId,
    ownerName: useChannel
      ? channel.name || 'Kanal'
      : artist?.name || 'Music artist',
    ownerImage: useChannel ? channel.avatar : artist?.imgArtist || artist?.img,
    title: pickLocalized(doc.description) || 'Shorts',
    cover: videoUrl || FALLBACK_IMG,
    extra: {
      shortsId: doc.id,
      videoId: doc.id,
      videoUrl,
      videoKind: 'Shorts',
      wishlistType: 'musicshorts',
      route: `/shorts?shortId=${doc.id}&shortsType=musicshorts&fromFeed=1`,
      createdAt: doc.createdAt || null,
      artistId: artist?.id || (Array.isArray(doc.artistId) ? doc.artistId[0] : doc.artistId) || '',
      artistName: artist?.name || '',
      ...channelFields(doc, channel),
    },
    doc,
  });
};

module.exports = {
  mapMovie,
  mapMusic,
  mapClipOrConcert,
  mapMovieShort,
  mapMusicShort,
  mapPost,
};
