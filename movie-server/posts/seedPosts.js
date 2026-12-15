require('dotenv').config();

const fs = require('fs');
const path = require('path');

const connectDB = require('../config/db');
const Post = require('./Post.model');

const POSTS_JSON = path.join(__dirname, '..', 'data', 'posts.json');

const normalizeMedia = (item) => {
  const type = item?.type === 'video' ? 'video' : 'image';
  const duration = Number(item?.durationSec);
  return {
    type,
    url: String(item?.url || '').trim(),
    thumbnail: String(item?.thumbnail || '').trim(),
    durationSec: type === 'video' && Number.isFinite(duration) ? duration : null,
  };
};

const seedPosts = async () => {
  const raw = fs.readFileSync(POSTS_JSON, 'utf8');
  const items = JSON.parse(raw);

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('posts.json is empty or invalid');
  }

  await Post.deleteMany({});

  let inserted = 0;
  for (const item of items) {
    const post = new Post({
      id: Number(item.id),
      channelId: String(item.channelId || '').trim(),
      text: {
        uz: String(item.text?.uz || ''),
        ru: String(item.text?.ru || ''),
      },
      media: Array.isArray(item.media) ? item.media.map(normalizeMedia).filter((row) => row.url) : [],
      likes: Number(item.likes) || 0,
      dislikes: Number(item.dislikes) || 0,
      commentsCount: Number(item.commentsCount) || 0,
      views: Number(item.views) || 0,
      createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
    });
    await post.save();
    inserted += 1;
  }

  console.log(`Posts seeded: ${inserted}`);
  return { total: inserted };
};

const run = async () => {
  try {
    await connectDB();
    await seedPosts();
    process.exit(0);
  } catch (error) {
    console.error('Post seed failed:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  run();
}

module.exports = seedPosts;
