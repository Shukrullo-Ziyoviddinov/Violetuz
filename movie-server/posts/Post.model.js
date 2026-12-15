const mongoose = require('mongoose');

const localizedTextSchema = new mongoose.Schema(
  {
    uz: { type: String, trim: true, default: '' },
    ru: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const postMediaSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['image', 'video'],
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    thumbnail: {
      type: String,
      trim: true,
      default: '',
    },
    durationSec: {
      type: Number,
      default: null,
    },
  },
  { _id: false }
);

const postSchema = new mongoose.Schema(
  {
    id: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    channelId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    text: {
      type: localizedTextSchema,
      default: () => ({ uz: '', ru: '' }),
    },
    media: {
      type: [postMediaSchema],
      default: [],
    },
    likes: {
      type: Number,
      default: 0,
      min: 0,
    },
    dislikes: {
      type: Number,
      default: 0,
      min: 0,
    },
    commentsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdAt: {
      type: Date,
      required: true,
      index: true,
    },
  },
  {
    strict: true,
    collection: 'posts',
    versionKey: false,
  }
);

postSchema.index({ channelId: 1, createdAt: -1 });

postSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const { _id, ...rest } = ret;
    return rest;
  },
});

const Post = mongoose.models.Post || mongoose.model('Post', postSchema);

module.exports = Post;
