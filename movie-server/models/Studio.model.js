const mongoose = require('mongoose');

const localizedStringSchema = new mongoose.Schema(
  {
    uz: { type: String, trim: true, default: '' },
    ru: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Home MovieStudio chips (/studio/:id).
 * filterStudio matches movie.movieStudios for RecommendedPage filtering.
 */
const studioSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: {
      type: localizedStringSchema,
      required: true,
    },
    img: {
      type: String,
      trim: true,
      default: '',
    },
    banner: {
      type: String,
      trim: true,
      default: '',
    },
    filterStudio: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      validate: {
        validator: (value) =>
          typeof value === 'string' ||
          (Array.isArray(value) && value.every((item) => typeof item === 'string')),
        message: 'filterStudio must be a string or an array of strings',
      },
    },
    sortOrder: {
      type: Number,
      default: 0,
      index: true,
    },
  },
  {
    strict: true,
    collection: 'studios',
    versionKey: false,
  }
);

studioSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const { _id, ...rest } = ret;
    return rest;
  },
});

const Studio = mongoose.models.Studio || mongoose.model('Studio', studioSchema);

module.exports = Studio;
