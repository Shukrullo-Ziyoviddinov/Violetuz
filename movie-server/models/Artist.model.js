const mongoose = require('mongoose');

const artistSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    img: {
      type: String,
      trim: true,
      default: '',
    },
    imgArtist: {
      type: String,
      trim: true,
      default: '',
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    subscribers: {
      type: Number,
      default: 0,
    },
  },
  {
    strict: true,
    collection: 'artists',
    versionKey: false,
  }
);

artistSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const { _id, ...rest } = ret;
    return rest;
  },
});

const Artist = mongoose.models.Artist || mongoose.model('Artist', artistSchema);

module.exports = Artist;
