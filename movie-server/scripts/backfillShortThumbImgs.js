require('dotenv').config();

const connectDB = require('../config/db');
const ShortVideo = require('../models/ShortVideo.model');
const MusicShort = require('../models/MusicShort.model');
const r2Service = require('../services/r2Service');
const { resolveLocalizedThumbImg } = require('../utils/shortThumbExtractor');

const parseArgs = (argv) => {
  const dryRun = argv.includes('--dry-run');
  const limitArg = argv.find((arg) => arg.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : 0;
  return { dryRun, limit: Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0 };
};

const backfillModel = async (Model, label, { dryRun, limit }) => {
  const query = {
    $or: [
      { 'thumbImg.uz': { $in: ['', null] }, 'video.uz': { $nin: ['', null] } },
      { 'thumbImg.ru': { $in: ['', null] }, 'video.ru': { $nin: ['', null] } },
      { thumbImg: { $exists: false } },
    ],
  };

  let cursor = Model.find(query).sort({ id: 1 }).select({ _id: 1, id: 1, video: 1, thumbImg: 1 }).lean();
  if (limit > 0) cursor = cursor.limit(limit);

  const docs = await cursor;
  let updated = 0;
  let skipped = 0;

  for (const doc of docs) {
    const existing = doc.thumbImg || {};
    if (dryRun) {
      console.log(`[dry-run] ${label} #${doc.id} would extract thumbImg`);
      updated += 1;
      continue;
    }

    const nextThumb = await resolveLocalizedThumbImg(doc.video || {}, existing);
    const changed =
      nextThumb.uz !== String(existing.uz || '') ||
      nextThumb.ru !== String(existing.ru || '');

    if (!changed) {
      skipped += 1;
      continue;
    }

    await Model.updateOne({ _id: doc._id }, { $set: { thumbImg: nextThumb } });
    updated += 1;
    console.log(`[ok] ${label} #${doc.id} -> uz:${Boolean(nextThumb.uz)} ru:${Boolean(nextThumb.ru)}`);
  }

  return { total: docs.length, updated, skipped };
};

const main = async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.dryRun && !r2Service.isR2Configured()) {
    throw new Error('R2 konfiguratsiyasi topilmadi (.env ni tekshiring)');
  }

  await connectDB();
  const shortRes = await backfillModel(ShortVideo, 'ShortVideo', opts);
  const musicRes = await backfillModel(MusicShort, 'MusicShort', opts);

  console.log('Done:', { shortRes, musicRes, dryRun: opts.dryRun });
  process.exit(0);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
