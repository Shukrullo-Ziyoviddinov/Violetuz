const RECENT_KEY = 'violet-chat-sticker-recent';

export const CHAT_STICKERS = [
  { file: 'AnimatedSticker.tgs', name: 'Stiker', q: 'stiker sticker tgs' },
  { file: 'AnimatedStickerbtgb.tgs', name: 'Stiker', q: 'stiker sticker tgs' },
  { file: 'AnimatedStickerddf.tgs', name: 'Stiker', q: 'stiker sticker tgs' },
];

const byFile = new Map(CHAT_STICKERS.map((item) => [item.file, item]));

export const stickerId = (file) => {
  const raw = String(file || '').trim();
  if (!raw || raw.includes('/') || raw.includes('\\') || raw.includes('..')) return '';
  return /\.tgs$/i.test(raw) ? raw : '';
};

export const stickerSrc = (file) => {
  const name = stickerId(file);
  return name ? `/animatsiya3D/${encodeURIComponent(name)}` : '';
};

export const stickerByFile = (file) => byFile.get(stickerId(file) || String(file || '')) || null;

export const stickerMatches = (item, query) => {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return true;
  return `${item.name} ${item.file} ${item.q}`.toLowerCase().includes(needle);
};

export const readRecentStickerIds = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    return (Array.isArray(raw) ? raw : []).map(stickerId).filter(Boolean).filter((file) => byFile.has(file));
  } catch {
    return [];
  }
};

export const rememberSticker = (file) => {
  const id = stickerId(file);
  if (!id) return readRecentStickerIds();
  const next = [id, ...readRecentStickerIds().filter((item) => item !== id)].slice(0, 24);
  window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
};
