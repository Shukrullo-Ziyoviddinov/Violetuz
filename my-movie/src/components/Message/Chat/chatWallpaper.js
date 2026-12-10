import { getDominantColor } from '../../../utils/dominantColor';

export const DEFAULT_CHAT_BG = '/img/chat-backgrounds/chat-bg-1.jpg';

const IMAGE_KEY = 'violet_chat_wallpaper';
const COLOR_KEY = 'violet_chat_wallpaper_color';

const absSrc = (image) => {
  const raw = String(image || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (typeof window === 'undefined') return raw;
  return `${window.location.origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
};

export const readWallpaper = () => {
  try {
    const image = localStorage.getItem(IMAGE_KEY) || DEFAULT_CHAT_BG;
    const raw = localStorage.getItem(COLOR_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const color = parsed && Number.isFinite(parsed.r) && Number.isFinite(parsed.g) && Number.isFinite(parsed.b)
      ? { r: parsed.r, g: parsed.g, b: parsed.b }
      : null;
    return { image, color };
  } catch {
    return { image: DEFAULT_CHAT_BG, color: null };
  }
};

export const writeWallpaper = (image, color) => {
  try {
    const src = String(image || '').trim();
    const prev = localStorage.getItem(IMAGE_KEY) || '';
    const hasColor = color && Number.isFinite(color.r) && Number.isFinite(color.g) && Number.isFinite(color.b);
    if (hasColor) {
      if (src && prev && src !== prev) return;
      if (src) localStorage.setItem(IMAGE_KEY, src);
      localStorage.setItem(COLOR_KEY, JSON.stringify({
        r: Math.round(color.r),
        g: Math.round(color.g),
        b: Math.round(color.b),
      }));
      return;
    }
    if (src) {
      localStorage.setItem(IMAGE_KEY, src);
      if (src !== prev) localStorage.removeItem(COLOR_KEY);
    }
  } catch {
    // localStorage to‘lsa ham chat ochiladi.
  }
};

export const wallpaperVars = (color) => {
  const rgb = color && Number.isFinite(color.r)
    ? color
    : null;
  if (!rgb) return {};
  return { '--chat-header-rgb': `${rgb.r}, ${rgb.g}, ${rgb.b}` };
};

export const wallpaperPageStyle = (wallpaper = readWallpaper()) => {
  const image = String(wallpaper?.image || DEFAULT_CHAT_BG).trim();
  const color = wallpaper?.color;
  return {
    ...wallpaperVars(color),
    ...(color && Number.isFinite(color.r)
      ? { backgroundColor: `rgb(${color.r}, ${color.g}, ${color.b})` }
      : {}),
    ...(image ? { backgroundImage: `url(${image})` } : {}),
  };
};

export const prefetchWallpaper = (image) => {
  const src = absSrc(image || readWallpaper().image);
  if (!src || typeof Image === 'undefined') return;
  const img = new Image();
  img.src = src;
};

export const rememberWallpaperColor = (image, color) => {
  writeWallpaper(image, color);
};

export const warmWallpaper = (image) => {
  const src = String(image || '').trim() || readWallpaper().image || DEFAULT_CHAT_BG;
  writeWallpaper(src);
  prefetchWallpaper(src);
  return getDominantColor(absSrc(src)).then((color) => {
    if (color) writeWallpaper(src, color);
    return color;
  }).catch(() => null);
};

{
  const boot = readWallpaper();
  prefetchWallpaper(boot.image);
  if (!boot.color) warmWallpaper(boot.image);
}
