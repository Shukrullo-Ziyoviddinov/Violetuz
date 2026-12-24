'use strict';

require('dotenv').config();
const connectDB = require('../config/db');
const ActorModel = require('../models/Actor.model');
const r2Service = require('../services/r2Service');
const { extractAndUploadThumb } = require('../utils/shortThumbExtractor');

const run = async () => {
  await connectDB();
  if (!r2Service.isR2Configured()) {
    console.error('R2 is not configured');
    process.exit(1);
  }

  const actors = await ActorModel.find({ 'videoDraphy.0': { $exists: true } }).lean();
  let updatedActors = 0;
  let updatedItems = 0;

  for (const actor of actors) {
    const list = Array.isArray(actor.videoDraphy) ? actor.videoDraphy : [];
    const next = [...list];
    let changed = false;

    for (let i = 0; i < next.length; i += 1) {
      const item = next[i];
      if (!item?.src || item.thumbImg) continue;
      try {
        const thumbImg = await extractAndUploadThumb(item.src);
        if (thumbImg) {
          next[i] = { ...item, thumbImg };
          changed = true;
          updatedItems += 1;
        }
      } catch (err) {
        console.warn(`Failed thumb for actor ${actor.id} item ${i}:`, err.message);
      }
    }

    if (changed) {
      await ActorModel.updateOne({ id: actor.id }, { $set: { videoDraphy: next } });
      updatedActors += 1;
    }
  }

  console.log(`Backfill done: ${updatedActors} actors, ${updatedItems} videoDraphy thumbs`);
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
