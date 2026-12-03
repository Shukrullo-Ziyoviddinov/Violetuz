/**
 * YUKLASH (faqat stiker). GIF / animatsiya / chat yuborish emas.
 *
 * Yangi .tgs qo‘shilsa:
 *   1) faylni my-movie/public/animatsiya3D ga qo‘ying
 *   2) chatStickers.js katalogiga nomini yozing
 *   3) movie-server da: node scripts/uploadChatStickersToR2.js
 *
 * R2 papka: chatStickers/  (alohida, chatGifs emas)
 * Bor obyekt qayta yozilmaydi. Chatga yuborishda qayta yuklanmaydi.
 *
 *   node scripts/uploadChatStickersToR2.js --dry-run
 *   node scripts/uploadChatStickersToR2.js
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { HeadObjectCommand } = require('@aws-sdk/client-s3');
const { R2_BUCKET_NAME } = require('../config/env');
const { putObject, isR2Configured, getR2Client } = require('../services/r2Service');

const STICKER_DIR = path.join(__dirname, '..', '..', 'my-movie', 'public', 'animatsiya3D');
const PREFIX = 'chatStickers';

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
  if (!fs.existsSync(STICKER_DIR)) {
    throw new Error(`Papka yo‘q: ${STICKER_DIR}`);
  }
  const names = fs.readdirSync(STICKER_DIR).filter((name) => {
    const abs = path.join(STICKER_DIR, name);
    return fs.statSync(abs).isFile() && path.extname(name).toLowerCase() === '.tgs';
  });
  console.log(`${names.length} TGS → ${PREFIX}/  bucket=${R2_BUCKET_NAME}${dryRun ? ' (dry-run)' : ''}`);
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  for (const name of names) {
    const key = `${PREFIX}/${name}`;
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
      const body = fs.readFileSync(path.join(STICKER_DIR, name));
      await putObject({ key, body, contentType: 'application/gzip' });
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
