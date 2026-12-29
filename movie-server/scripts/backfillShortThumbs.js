'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const ShortVideo = require('../models/ShortVideo.model');
const MusicShort = require('../models/MusicShort.model');
const r2Service = require('../services/r2Service');
const { extractAndUploadThumb } = require('../utils/shortThumbExtractor');

const PUBLIC_ROOT = path.resolve(__dirname, '../../my-movie/public');
const DRY_RUN = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');

const resolveInputSource = (rawUrl) => {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/')) {
    const localPath = path.join(PUBLIC_ROOT, value.replace(/^\/+/, ''));
    if (fs.existsSync(localPath)) return localPath;
  }
  return null;
};

const backfillCollection = async (Model, label, uploadedBySource) => {
  const docs = await Model.find({})
    .select({ _id: 1, id: 1, video: 1, thumbImg: 1 })
    .lean();

  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const doc of docs) {
    const existingUz = String(doc?.thumbImg?.uz || '').trim();
    const existingRu = String(doc?.thumbImg?.ru || '').trim();
    const videoUz = String(doc?.video?.uz || '').trim();
    const videoRu = String(doc?.video?.ru || '').trim();

    const needsUz = FORCE || (!existingUz && Boolean(videoUz));
    const needsRu = FORCE || (!existingRu && Boolean(videoRu));
    if (!needsUz && !needsRu) {
      skipped += 1;
      continue;
    }

    const resolveThumb = async (videoUrl, currentThumb) => {
      if (!videoUrl) return currentThumb || '';
      const src = resolveInputSource(videoUrl);
      if (!src) return currentThumb || '';
      if (uploadedBySource.has(src)) return uploadedBySource.get(src);
      if (DRY_RUN) {
        const fakeUrl = `[dry-run] shortsVideokader/${path.basename(src)}.webp`;
        uploadedBySource.set(src, fakeUrl);
        return fakeUrl;
      }
      const url = await extractAndUploadThumb(src);
      uploadedBySource.set(src, url);
      return url;
    };

    try {
      const nextUz = needsUz ? await resolveThumb(videoUz, existingUz) : existingUz;
      const nextRu = needsRu
        ? (videoRu && videoRu === videoUz && nextUz ? nextUz : await resolveThumb(videoRu, existingRu))
        : existingRu;

      if (!nextUz && !nextRu) {
        failed += 1;
        continue;
      }

      if (!DRY_RUN) {
        await Model.updateOne(
          { _id: doc._id },
          { $set: { thumbImg: { uz: nextUz, ru: nextRu || nextUz } } }
        );
      }
      updated += 1;
    } catch (err) {
      failed += 1;
      console.error(`[${label}] id=${doc.id} failed:`, err && err.message ? err.message : err);
    }
  }

  console.log(`[${label}] total=${docs.length} updated=${updated} skipped=${skipped} failed=${failed}`);
  return { total: docs.length, updated, skipped, failed };
};

const main = async () => {
  if (!DRY_RUN) {
    r2Service.assertR2Configured();
  }
  await connectDB();
  const uploadedBySource = new Map();

  try {
    await backfillCollection(ShortVideo, 'shortsVideos', uploadedBySource);
    await backfillCollection(MusicShort, 'musicShorts', uploadedBySource);
    console.log(`Unique R2 thumbnails uploaded in shortsVideokader/: ${uploadedBySource.size}`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((err) => {
  console.error('backfillShortThumbs failed:', err);
  process.exit(1);
});
