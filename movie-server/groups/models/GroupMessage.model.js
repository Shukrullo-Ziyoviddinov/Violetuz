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
    voice: {
      duration: Number,
      url: {
        type: String,
        trim: true,
        maxlength: 500,
        default: '',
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
