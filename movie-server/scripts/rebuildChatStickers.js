const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', '..', 'my-movie', 'public', 'animatsiya3D');
const dest = path.join(__dirname, '..', '..', 'my-movie', 'src', 'components', 'Message', 'Chat', 'chatStickers.js');

const files = fs.readdirSync(dir).filter((name) => {
  const abs = path.join(dir, name);
  return fs.statSync(abs).isFile()
    && /\.tgs$/i.test(name)
    && !name.includes('/')
    && !name.includes('\\')
    && !name.includes('..');
}).sort((a, b) => a.localeCompare(b, 'en'));

const items = files.map((file) => ({
  file,
  name: 'Stiker',
  q: 'stiker sticker tgs ' + file.replace(/\.tgs$/i, ''),
}));

const body = [
  "const RECENT_KEY = 'violet-chat-sticker-recent';",
  '',
  'export const CHAT_STICKERS = ' + JSON.stringify(items, null, 2) + ';',
  '',
  'const byFile = new Map(CHAT_STICKERS.map((item) => [item.file, item]));',
  '',
  'export const stickerId = (file) => {',
  "  const raw = String(file || '').trim();",
  "  if (!raw || raw.includes('/') || raw.includes('\\\\') || raw.includes('..')) return '';",
  '  return /\\.tgs$/i.test(raw) ? raw : \'\';',
  '};',
  '',
  'export const stickerSrc = (file) => {',
  '  const name = stickerId(file);',
  "  return name ? '/animatsiya3D/' + encodeURIComponent(name) : '';",
  '};',
  '',
  'export const stickerByFile = (file) => byFile.get(stickerId(file) || String(file || \'\')) || null;',
  '',
  'export const stickerMatches = (item, query) => {',
  "  const needle = String(query || '').trim().toLowerCase();",
  '  if (!needle) return true;',
  "  return (item.name + ' ' + item.file + ' ' + item.q).toLowerCase().includes(needle);",
  '};',
  '',
  'export const readRecentStickerIds = () => {',
  '  try {',
  "    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');",
  "    return (Array.isArray(raw) ? raw : []).map(stickerId).filter(Boolean).filter((file) => byFile.has(file));",
  '  } catch {',
  '    return [];',
  '  }',
  '};',
  '',
  'export const rememberSticker = (file) => {',
  '  const id = stickerId(file);',
  '  if (!id) return readRecentStickerIds();',
  '  const next = [id, ...readRecentStickerIds().filter((item) => item !== id)].slice(0, 24);',
  '  window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));',
  '  return next;',
  '};',
  '',
].join('\n');

fs.writeFileSync(dest, body);
console.log('wrote ' + files.length + ' tgs');
