'use strict';

const fs = require('fs');
const path = require('path');

const gifDir = path.join(__dirname, '..', '..', 'my-movie', 'public', 'Gif');
const outPath = path.join(__dirname, '..', '..', 'my-movie', 'src', 'components', 'Message', 'Chat', 'chatGifs.js');

const META = {
  laugh: { name: 'Kulgi', tint: '#f5c542', q: 'Kulgi kulgi kulish jilmayish laugh smile joy' },
  love: { name: 'Sevgi', tint: '#fb7185', q: 'Sevgi sevgi yurak busa kiss love hug' },
  fear: { name: 'Qo‘rquv', tint: '#a78bfa', q: 'Qo‘rquv qorquv qoqinchli vahima scream scare panic' },
  shock: { name: 'Reaksiya', tint: '#38bdf8', q: 'Reaksiya reaksiya hayron' },
  sad: { name: 'Xafa', tint: '#38bdf8', cat: 'shock', q: 'Xafa xafa yiglamoq sad cry' },
  angry: { name: 'Jahli', tint: '#38bdf8', cat: 'shock', q: 'Jahli jahl angry mad' },
};

const tokens = (name) => String(name || '')
  .replace(/\.[^.]+$/, '')
  .replace(/[_-]+/g, ' ')
  .replace(/[()]/g, ' ')
  .trim();

const classify = (file) => {
  const t = file.toLowerCase();
  if (/love|hug|kiss|heart|sevg|valentine/.test(t)) return 'love';
  if (/scare|scary|scream|panic|horrified|fear|😨|vahima/.test(t)) return 'fear';
  if (/laugh|smile|joy|crazy|kulgi|smirk|funny|puke|bean/.test(t)) return 'laugh';
  if (/sad|cry|weary|😞|😭|xafa/.test(t)) return 'sad';
  if (/angry|jahli|злость/.test(t)) return 'angry';
  return '';
};

const src = fs.readFileSync(outPath, 'utf8');
const old = [];
const block = src.slice(src.indexOf('export const CHAT_GIFS = [') + 'export const CHAT_GIFS = ['.length, src.lastIndexOf('];'));
const parts = block.split(/\n  \},\n/);
for (const part of parts) {
  const file = part.match(/"file": "((?:\\.|[^"\\])*)"/);
  if (!file) continue;
  const name = part.match(/"name": "((?:\\.|[^"\\])*)"/);
  const cat = part.match(/"cat": "((?:\\.|[^"\\])*)"/);
  const tint = part.match(/"tint": "((?:\\.|[^"\\])*)"/);
  const q = part.match(/"q": "((?:\\.|[^"\\])*)"/);
  old.push({
    file: JSON.parse(`"${file[1]}"`),
    name: name ? JSON.parse(`"${name[1]}"`) : 'Reaksiya',
    cat: cat ? cat[1] : 'shock',
    tint: tint ? tint[1] : '#38bdf8',
    q: q ? JSON.parse(`"${q[1]}"`) : 'Reaksiya',
  });
}
const byOld = new Map(old.map((item) => [item.file.toLowerCase(), item]));

const files = fs.readdirSync(gifDir)
  .filter((n) => /\.(mp4|mov)$/i.test(n) && fs.statSync(path.join(gifDir, n)).isFile())
  .sort((a, b) => a.localeCompare(b, 'en'));

const items = [];
const leftover = [];
for (const file of files) {
  const prev = byOld.get(file.toLowerCase());
  if (prev) {
    items.push({ ...prev, file });
    continue;
  }
  leftover.push(file);
}

const counts = { laugh: 0, shock: 0, love: 0, fear: 0 };
for (const item of items) counts[item.cat] = (counts[item.cat] || 0) + 1;

for (const file of leftover) {
  let kind = classify(file);
  let cat = kind === 'sad' || kind === 'angry' ? 'shock' : kind;
  if (!cat) {
    cat = Object.keys(counts).sort((a, b) => counts[a] - counts[b])[0];
  }
  const pack = META[kind] || META[cat];
  const extra = tokens(file);
  items.push({
    file,
    name: pack.name,
    cat: pack.cat || cat,
    tint: pack.tint,
    q: `${pack.q} ${extra}`.trim(),
  });
  counts[pack.cat || cat] += 1;
}

const target = Math.floor(items.length / 4);
const steal = (cat) => {
  while (counts[cat] < target) {
    const idx = items.findIndex((item) => item.cat === 'shock' && item.name === 'Reaksiya');
    if (idx < 0) break;
    const pack = META[cat];
    items[idx] = {
      ...items[idx],
      name: pack.name,
      cat,
      tint: pack.tint,
      q: `${pack.q} ${tokens(items[idx].file)}`.trim(),
    };
    counts.shock -= 1;
    counts[cat] += 1;
  }
};
steal('laugh');
steal('love');
steal('fear');

items.sort((a, b) => a.file.localeCompare(b.file, 'en'));

const footer = src.slice(src.indexOf('\nconst byFile = new Map'));
const body = items.map((item) => `  {
    "file": ${JSON.stringify(item.file)},
    "name": ${JSON.stringify(item.name)},
    "cat": ${JSON.stringify(item.cat)},
    "tint": ${JSON.stringify(item.tint)},
    "q": ${JSON.stringify(item.q)}
  }`).join(',\n');

const next = `import { emojiMatches } from './chatEmojis';

const RECENT_KEY = 'violet-chat-gif-recent';
const RECENT_MAX = 24;

export const CHAT_GIFS = [
${body}
];
${footer}`;

fs.writeFileSync(outPath, next);
console.log(JSON.stringify({
  wrote: items.length,
  kept: items.length - leftover.length,
  added: leftover.length,
  counts,
}, null, 2));
