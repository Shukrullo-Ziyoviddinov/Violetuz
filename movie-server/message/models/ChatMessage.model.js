'use strict';

const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChatConversation',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientId: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    text: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    voice: {
      duration: Number,
      url: {
        type: String,
        trim: true,
        maxlength: 500,
        default: '',
      },
    },
    video: {
      url: {
        type: String,
        trim: true,
        maxlength: 500,
        default: '',
      },
      duration: {
        type: Number,
        min: 0,
        max: 60,
        default: 0,
      },
      start: {
        type: Number,
        min: 0,
        max: 60,
        default: 0,
      },
      viewOnce: {
        type: Boolean,
        default: false,
      },
      poster: {
        type: String,
        trim: true,
        maxlength: 500,
        default: '',
      },
    },
    animated: {
      type: Boolean,
      default: false,
    },
    animationId: {
      type: String,
      trim: true,
      maxlength: 16,
      default: '',
    },
    gif: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    sticker: {
      type: String,
      trim: true,
      maxlength: 180,
      default: '',
    },
    photos: [{
      type: String,
      trim: true,
      maxlength: 500,
    }],
    clips: [{
      url: { type: String, trim: true, maxlength: 500 },
      poster: { type: String, trim: true, maxlength: 500 },
      width: { type: Number, min: 1, max: 8000 },
      height: { type: Number, min: 1, max: 8000 },
      duration: { type: Number, min: 0, max: 7200, default: 0 },
    }],
    link: {
      url: { type: String, trim: true, maxlength: 500, default: '' },
      kind: { type: String, trim: true, maxlength: 12, default: '' },
      title: { type: String, trim: true, maxlength: 180, default: '' },
      site: { type: String, trim: true, maxlength: 80, default: '' },
      image: { type: String, trim: true, maxlength: 500, default: '' },
      path: { type: String, trim: true, maxlength: 300, default: '' },
    },
    groupShare: {
      id: { type: String, trim: true, maxlength: 24, default: '' },
      slug: { type: String, trim: true, maxlength: 30, default: '' },
      name: { type: String, trim: true, maxlength: 80, default: '' },
      avatar: { type: String, trim: true, maxlength: 500, default: '' },
      memberCount: { type: Number, min: 0, max: 100000, default: 0 },
    },
    contentShare: require('../contentShare/schema').contentShareFields(),
    readAt: {
      type: Date,
      default: null,
    },
    hiddenFor: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    pinnedFor: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
      at: {
        type: Date,
        default: Date.now,
      },
    }],
    reactions: [{
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
      emoji: {
        type: String,
        trim: true,
        maxlength: 32,
      },
      emojiId: {
        type: String,
        trim: true,
        maxlength: 32,
        default: '',
      },
      at: {
        type: Date,
        default: Date.now,
      },
    }],
    replyTo: {
      messageId: { type: String, trim: true, maxlength: 64 },
      senderId: { type: String, trim: true, maxlength: 64 },
      text: { type: String, trim: true, maxlength: 2000 },
      animated: { type: Boolean, default: false },
      animationId: { type: String, trim: true, maxlength: 16, default: '' },
      gif: { type: String, trim: true, maxlength: 500, default: '' },
      sticker: { type: String, trim: true, maxlength: 180, default: '' },
      photo: { type: String, trim: true, maxlength: 500, default: '' },
      video: {
        url: { type: String, trim: true, maxlength: 500, default: '' },
        poster: { type: String, trim: true, maxlength: 500, default: '' },
        duration: { type: Number, min: 0, max: 60, default: 0 },
        start: { type: Number, min: 0, max: 60, default: 0 },
      },
      clips: [{
        url: { type: String, trim: true, maxlength: 500 },
        poster: { type: String, trim: true, maxlength: 500 },
        width: { type: Number, min: 1, max: 8000 },
        height: { type: Number, min: 1, max: 8000 },
      }],
    },
  },
  {
    timestamps: true,
    collection: 'chat_messages',
  }
);

chatMessageSchema.index({ conversationId: 1, createdAt: -1 });
chatMessageSchema.index({ conversationId: 1, recipientId: 1, readAt: 1 });

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
