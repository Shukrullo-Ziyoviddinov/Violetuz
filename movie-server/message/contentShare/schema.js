'use strict';

const mongoose = require('mongoose');

const loc = () => ({
  uz: { type: String, trim: true, maxlength: 160, default: '' },
  ru: { type: String, trim: true, maxlength: 160, default: '' },
});

const posterLoc = () => ({
  uz: { type: String, trim: true, maxlength: 500, default: '' },
  ru: { type: String, trim: true, maxlength: 500, default: '' },
});

const contentShareFields = () => ({
  kind: { type: String, trim: true, maxlength: 24, default: '' },
  id: { type: String, trim: true, maxlength: 64, default: '' },
  path: { type: String, trim: true, maxlength: 180, default: '' },
  title: loc(),
  poster: posterLoc(),
  meta: loc(),
  covers: { type: [String], default: [] },
  count: { type: Number, default: null },
  age: { type: Number, default: null },
  rating: { type: Number, default: null },
  badge: { type: String, trim: true, maxlength: 12, default: '' },
  post: { type: mongoose.Schema.Types.Mixed, default: null },
});

module.exports = {
  contentShareFields,
};
