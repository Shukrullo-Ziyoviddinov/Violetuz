/**
 * YUKLASH (faqat GIF). Stiker / animatsiya / chat yuborish emas.
 *
 * Yangi GIF (mp4/mov/webm) qo‘shilsa:
 *   1) faylni my-movie/public/Gif ga qo‘ying
 *   2) chatGifs.js katalogiga nomini yozing
 *   3) movie-server da: node scripts/uploadChatGifsToR2.js
 *
 * R2 papka: chatGifs/  (alohida, chatStickers emas)
 * Bor obyekt qayta yozilmaydi. Chatga yuborishda qayta yuklanmaydi.
 *
 *   node scripts/uploadChatGifsToR2.js --dry-run
 *   node scripts/uploadChatGifsToR2.js
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { HeadObjectCommand } = require('@aws-sdk/client-s3');
const { R2_BUCKET_NAME } = require('../config/env');
const { putObject, isR2Configured, getR2Client } = require('../services/r2Service');

const GIF_DIR = path.join(__dirname, '..', '..', 'my-movie', 'public', 'Gif');
const PREFIX = 'chatGifs';

const MIME = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

const parseArgs = (argv) => ({
  dryRun: argv.includes('--dry-run'),
});

const exists = async (key) => {
  try {
    await getR2Client().send(new HeadObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
    }));
    return true;
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    if (status === 404 || err?.name === 'NotFound' || err?.name === 'NoSuchKey') return false;
    throw err;
  }
};

const main = async () => {
  const { dryRun } = parseArgs(process.argv.slice(2));
  if (!isR2Configured()) {
    throw new Error('R2 sozlanmagan');
  }
  if (!fs.existsSync(GIF_DIR)) {
    throw new Error(`Papka yo‘q: ${GIF_DIR}`);
  }
  const names = fs.readdirSync(GIF_DIR).filter((name) => {
    const abs = path.join(GIF_DIR, name);
    return fs.statSync(abs).isFile() && MIME[path.extname(name).toLowerCase()];
  });
  console.log(`${names.length} GIF → ${PREFIX}/  bucket=${R2_BUCKET_NAME}${dryRun ? ' (dry-run)' : ''}`);
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  for (const name of names) {
    const key = `${PREFIX}/${name}`;
    const contentType = MIME[path.extname(name).toLowerCase()];
    try {
      if (dryRun) {
        console.log(`  dry-run ${key}`);
        uploaded += 1;
        continue;
      }
      if (await exists(key)) {
        skipped += 1;
        continue;
      }
      const body = fs.readFileSync(path.join(GIF_DIR, name));
      await putObject({ key, body, contentType });
      uploaded += 1;
      console.log(`  uploaded ${key}`);
    } catch (err) {
      failed += 1;
      console.error(`  FAIL ${key}: ${err.message}`);
    }
  }
  console.log(`done uploaded=${uploaded} skipped=${skipped} failed=${failed}`);
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
