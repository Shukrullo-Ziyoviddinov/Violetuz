const APP_ROOTS = new Set([
  'admin',
  'actor',
  'category',
  'channel',
  'chats',
  'feed',
  'groups',
  'like-history',
  'messages',
  'movie',
  'music',
  'profile',
  'rating-page',
  'recommended',
  'shorts',
  'similar-movies',
  'triller',
  'user',
  'wishlist',
]);

/** 1:1, guruh va invite slug — navbar yashirin, chat-header ochiq. */
export const isOpenChatPath = (pathname) => {
  const path = String(pathname || '');
  if (path.startsWith('/chats/')) return true;
  if (/^\/groups\/[^/]+$/.test(path)) return true;
  const match = path.match(/^\/([^/]+)$/);
  if (!match) return false;
  const slug = match[1];
  if (APP_ROOTS.has(slug.toLowerCase())) return false;
  return /^[a-zA-Z0-9_.]{3,30}$/.test(slug);
};
