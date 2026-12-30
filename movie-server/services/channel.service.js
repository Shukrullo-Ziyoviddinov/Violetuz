const ChannelModel = require('../models/Channel.model');
const MovieModel = require('../models/Movie.model');
const { checkChannelUsernameAvailability } = require('./channelUsername');
const { badRequest, notFound } = require('../utils/errors');

const toPublicBanner = (item) => {
  if (!item || typeof item !== 'object') return null;
  const img = String(item.img || item.image || '').trim();
  if (!img) return null;
  const movieId = Number(item.movieId);
  return {
    id: item._id ? String(item._id) : String(item.id || ''),
    img,
    movieId: Number.isFinite(movieId) ? movieId : null,
  };
};

const toPublicProfileBanner = (profileBanner) => {
  const banners = Array.isArray(profileBanner?.banners)
    ? profileBanner.banners.map(toPublicBanner).filter(Boolean)
    : [];
  return { banners };
};

const stripMongoId = (doc) => {
  if (!doc) return doc;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const { _id, usernameNormalized, profileBanner, ...rest } = plain;
  return { ...rest, profileBanner: toPublicProfileBanner(profileBanner) };
};

const attachBannerTitleImages = async (channels = []) => {
  const list = Array.isArray(channels) ? channels : [];
  const movieIdSet = new Set();

  for (const channel of list) {
    const banners = channel?.profileBanner?.banners;
    if (!Array.isArray(banners)) continue;
    for (const banner of banners) {
      const id = Number(banner?.movieId);
      if (Number.isSafeInteger(id) && id > 0) movieIdSet.add(id);
    }
  }

  if (movieIdSet.size === 0) return list;

  const docs = await MovieModel.find({ id: { $in: [...movieIdSet] } })
    .select({ _id: 0, id: 1, titleImg: 1 })
    .lean();
  const titleImgById = new Map(
    (docs || []).map((doc) => [String(doc.id), doc.titleImg ?? null])
  );

  return list.map((channel) => {
    const banners = channel?.profileBanner?.banners;
    if (!Array.isArray(banners) || banners.length === 0) return channel;
    return {
      ...channel,
      profileBanner: {
        banners: banners.map((banner) => {
          const id = Number(banner?.movieId);
          if (!Number.isSafeInteger(id) || id <= 0) return banner;
          return {
            ...banner,
            titleImg: titleImgById.get(String(id)) ?? null,
          };
        }),
      },
    };
  });
};

class ChannelService {
  async getAll() {
    const items = await ChannelModel.find({}).sort({ sortOrder: 1, name: 1, id: 1 }).lean();
    return attachBannerTitleImages(items.map(stripMongoId));
  }

  async getById(id) {
    const channelId = String(id || '').trim();
    if (!channelId) {
      throw badRequest(`Invalid channel id: ${id}`);
    }

    const item = await ChannelModel.findOne({ id: channelId }).lean();
    if (!item) {
      throw notFound(`Channel not found: ${id}`);
    }

    const [hydrated] = await attachBannerTitleImages([stripMongoId(item)]);
    return hydrated;
  }

  /** Kanal @username bandmi: users, channels, groups — bir xil Violet qoida. */
  async checkUsernameAvailability(rawUsername, excludeChannelId = null) {
    return checkChannelUsernameAvailability(rawUsername, excludeChannelId);
  }

  /** Obuna yozuvi uchun kanal nusxasi. User yoki aktor hujjatiga yozilmaydi. */
  async getFollowSnapshot(id) {
    const channel = await this.getById(id);
    return {
      id: channel.id,
      name: channel.name,
      username: channel.username,
      avatar: channel.avatar || '',
      profileBanner: channel.profileBanner || { banners: [] },
      subscribers: channel.subscribers ?? 0,
    };
  }
}

module.exports = new ChannelService();
