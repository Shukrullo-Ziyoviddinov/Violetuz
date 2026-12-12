'use strict';

const mongoose = require('mongoose');

const KINDS = Object.freeze(['user', 'channel', 'actor', 'artist', 'group']);

const messageSearchHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      required: true,
      enum: KINDS,
    },
    itemId: {
      type: String,
      required: true,
      trim: true,
    },
    name: { type: String, trim: true, maxlength: 120, default: '' },
    username: { type: String, trim: true, maxlength: 40, default: '' },
    avatar: { type: String, trim: true, maxlength: 500, default: '' },
    clickedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'message_search_history',
  }
);

messageSearchHistorySchema.index({ userId: 1, kind: 1, itemId: 1 }, { unique: true });
messageSearchHistorySchema.index({ userId: 1, clickedAt: -1 });

module.exports = mongoose.model('MessageSearchHistory', messageSearchHistorySchema);
module.exports.KINDS = KINDS;
