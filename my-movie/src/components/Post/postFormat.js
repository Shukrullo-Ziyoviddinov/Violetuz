const pad = (value) => String(value).padStart(2, '0');

const startOfDay = (date) => {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next.getTime();
};

export const formatPostDuration = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(secs)}`;
  return `${minutes}:${pad(secs)}`;
};

export const formatPostViews = (value, lang = 'uz') => {
  const whole = Math.max(0, Math.floor(Number(value) || 0));
  if (whole < 1000) return String(whole);
  const scaled = Math.floor(whole / 100) / 10;
  const number = String(scaled).replace('.', ',');
  return String(lang || '').toLowerCase().startsWith('ru') ? `${number} тыс.` : `${number} ming`;
};

export const formatPostTime = (value, lang = 'uz') => {
  const isRu = String(lang || '').toLowerCase().startsWith('ru');
  const date = new Date(value);
  const time = date.getTime();
  if (!Number.isFinite(time) || time <= 0) return '';

  const now = Date.now();
  const today = startOfDay(now);
  const thatDay = startOfDay(date);
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;

  if (thatDay === today) {
    return isRu ? `Сегодня, ${clock}` : `Bugun, ${clock}`;
  }
  if (thatDay === today - 86400000) {
    return isRu ? 'Вчера' : 'Kecha';
  }

  const days = Math.floor((today - thatDay) / 86400000);
  if (days < 7) {
    return isRu ? `${days} дн. назад` : `${days} kun oldin`;
  }
  const weeks = Math.floor(days / 7);
  if (days < 30) {
    return isRu ? `${weeks} нед. назад` : `${weeks} hafta oldin`;
  }
  const months = Math.floor(days / 30);
  if (days < 365) {
    return isRu ? `${months} мес. назад` : `${months} oy oldin`;
  }
  const years = Math.floor(days / 365);
  return isRu ? `${years} г. назад` : `${years} yil oldin`;
};

export const getPostMediaLayout = (count) => {
  if (count <= 0) return 'none';
  if (count === 1) return 'single';
  if (count === 2) return 'pair';
  if (count <= 6) return 'mosaic';
  return 'quad';
};

export const visibleMediaCount = (layout) => {
  if (layout === 'single') return 1;
  if (layout === 'pair') return 2;
  if (layout === 'mosaic') return 3;
  if (layout === 'quad') return 4;
  return 0;
};

export const getPostSharePath = (channelId, postId) => {
  const channel = String(channelId || '').trim();
  const id = String(postId ?? '').trim();
  if (!channel || !id) return '';
  return `/channel/${encodeURIComponent(channel)}?post=${encodeURIComponent(id)}`;
};
