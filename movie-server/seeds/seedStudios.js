require('dotenv').config();

const fs = require('fs');

const connectDB = require('../config/db');
const Studio = require('../models/Studio.model');
const { STUDIOS_JSON } = require('../config/paths');

const seedStudios = async () => {
  const raw = fs.readFileSync(STUDIOS_JSON, 'utf8');
  const items = JSON.parse(raw);

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('studios.json is empty or invalid');
  }

  await Studio.deleteMany({});

  let inserted = 0;

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const studioData = {
      ...item,
      id: String(item.id).trim(),
      sortOrder: index + 1,
    };

    const studio = new Studio(studioData);
    await studio.save();
    inserted += 1;
  }

  const ids = (
    await Studio.find({}, { id: 1 }).sort({ sortOrder: 1 }).lean()
  ).map((item) => item.id);

  console.log(`Studios seeded: ${inserted}`);
  console.log(`sortOrder range: 1 - ${inserted}`);
  console.log(`Ids: ${ids.join(', ')}`);

  return {
    total: inserted,
    ids,
  };
};

const run = async () => {
  try {
    await connectDB();
    await seedStudios();
    process.exit(0);
  } catch (error) {
    console.error('Studio seed failed:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  run();
}

module.exports = seedStudios;
