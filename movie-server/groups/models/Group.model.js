const mongoose = require('mongoose');
const crypto = require('crypto');

const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;

const groupSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    /** Public R2 URL under groups/. Empty until a photo is uploaded. */
    avatar: {
      type: String,
      trim: true,
      maxlength: 800,
      default: '',
    },
    visibility: {
      type: String,
      enum: ['secret', 'public'],
      required: true,
      default: 'secret',
      index: true,
    },
    /** Display @username. Only public groups. */
    username: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    usernameNormalized: {
      type: String,
      trim: true,
      lowercase: true,
    },
    /** Invite token for secret groups — generated on create. */
    secretToken: {
      type: String,
      trim: true,
    },
    members: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: () => [],
    },
    admins: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          title: {
            type: String,
            trim: true,
            maxlength: 40,
            default: '',
          },
          rights: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({}),
          },
        },
      ],
      default: () => [],
    },
    /** all | admins | none — kim guruhga yoza oladi. Default: hamma. */
    writeAccess: {
      type: String,
      enum: ['all', 'admins', 'none'],
      default: 'all',
    },
    /** false = faqat ega rasm/video/ovoz/video-xabar yuboradi. Default: yoqilgan. */
    allowMedia: {
      type: Boolean,
      default: true,
    },
    /** all | admins — kim xabar qadaydi. Default: adminlar (huquq bilan). */
    pinAccess: {
      type: String,
      enum: ['all', 'admins'],
      default: 'admins',
    },
    hiddenFor: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    /** Guruhdan butunlay chiqarilgan: qayta qo‘shila olmaydi. */
    blockedUsers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    /** A’zo chiqsa ham qoladi: until yo‘q = hardoim. */
    writeBans: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          until: {
            type: Date,
            default: null,
          },
          duration: {
            type: String,
            trim: true,
            maxlength: 12,
            default: '',
          },
        },
      ],
      default: () => [],
    },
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
  },
  {
    timestamps: true,
    collection: 'groups',
  }
);

groupSchema.index(
  { usernameNormalized: 1 },
  { unique: true, sparse: true }
);
groupSchema.index(
  { secretToken: 1 },
  { unique: true, sparse: true }
);
groupSchema.index({ members: 1, updatedAt: -1 });

groupSchema.pre('validate', function normalizeGroupIdentity() {
  const visibility = this.visibility === 'public' ? 'public' : 'secret';
  this.visibility = visibility;

  if (visibility === 'public') {
    const username = String(this.username || '').trim().replace(/^@+/, '');
    this.username = username;
    this.set('usernameNormalized', username.toLowerCase());
    this.set('secretToken', undefined);
    if (!USERNAME_RE.test(username) || username.includes('-')) {
      this.invalidate('username', 'Username 3–30 belgi: harf, raqam, _ yoki .');
    }
  } else {
    this.username = '';
    this.set('usernameNormalized', undefined);
    if (!this.secretToken) {
      const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
      const bytes = crypto.randomBytes(6);
      let slug = '';
      for (let i = 0; i < 6; i += 1) slug += chars[bytes[i] % chars.length];
      this.set('secretToken', slug);
    } else {
      this.set('secretToken', String(this.secretToken).trim().toLowerCase());
    }
  }

  const ownerId = this.ownerId;
  if (ownerId && (!Array.isArray(this.members) || this.members.length === 0)) {
    this.members = [ownerId];
  }
});

groupSchema.methods.toPublicJSON = function toPublicJSON({ includeSecret = false } = {}) {
  const payload = {
    id: String(this._id),
    ownerId: String(this.ownerId),
    name: this.name,
    description: this.description || '',
    avatar: this.avatar || '',
    visibility: this.visibility,
    username: this.visibility === 'public' ? this.username : '',
    memberCount: Array.isArray(this.members) ? this.members.length : 0,
    adminIds: (Array.isArray(this.admins) ? this.admins : [])
      .map((row) => String(row?.userId || '').trim())
      .filter(Boolean),
    admins: (Array.isArray(this.admins) ? this.admins : [])
      .map((row) => ({
        userId: String(row?.userId || '').trim(),
        title: String(row?.title || '').trim(),
        rights: row?.rights && typeof row.rights === 'object' && !Array.isArray(row.rights)
          ? row.rights
          : {},
      }))
      .filter((row) => row.userId),
    writeAccess: this.writeAccess === 'admins' || this.writeAccess === 'none' ? this.writeAccess : 'all',
    allowMedia: this.allowMedia !== false,
    pinAccess: this.pinAccess === 'all' ? 'all' : 'admins',
    writeBans: (Array.isArray(this.writeBans) ? this.writeBans : [])
      .map((row) => {
        const userId = String(row?.userId || '').trim();
        if (!userId) return null;
        const duration = String(row?.duration || '').trim();
        if (row?.until == null) {
          return { userId, until: 'forever', ...(duration ? { duration } : { duration: 'forever' }) };
        }
        const at = new Date(row.until).getTime();
        if (!Number.isFinite(at) || at <= Date.now()) return null;
        return {
          userId,
          until: new Date(at).toISOString(),
          ...(duration ? { duration } : {}),
        };
      })
      .filter(Boolean),
    createdAt: this.createdAt,
  };
  if (includeSecret && this.visibility === 'secret' && this.secretToken) {
    payload.secretToken = this.secretToken;
  }
  return payload;
};

const Group = mongoose.models.Group || mongoose.model('Group', groupSchema);

module.exports = Group;
