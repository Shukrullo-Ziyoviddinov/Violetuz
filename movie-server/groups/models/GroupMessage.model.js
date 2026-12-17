const mongoose = require('mongoose');

const groupMessageSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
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
      viewedBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      }],
    },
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
    contentShare: require('../../message/contentShare/schema').contentShareFields(),
    reads: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
          },
          at: {
            type: Date,
          },
        },
      ],
      default: () => [],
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
      clips: [{
        url: { type: String, trim: true, maxlength: 500 },
        poster: { type: String, trim: true, maxlength: 500 },
        width: { type: Number, min: 1, max: 8000 },
        height: { type: Number, min: 1, max: 8000 },
      }],
      video: {
        url: { type: String, trim: true, maxlength: 500, default: '' },
        poster: { type: String, trim: true, maxlength: 500, default: '' },
        duration: { type: Number, min: 0, max: 60, default: 0 },
        start: { type: Number, min: 0, max: 60, default: 0 },
      },
    },
  },
  {
    timestamps: true,
    collection: 'group_messages',
  }
);

groupMessageSchema.index({ groupId: 1, createdAt: -1 });

const GroupMessage = mongoose.models.GroupMessage || mongoose.model('GroupMessage', groupMessageSchema);

module.exports = GroupMessage;
