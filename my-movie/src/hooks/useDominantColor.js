import { useEffect, useState } from 'react';
import { colorImageKey, getDominantColor, peekDominantColor, watchDominantColor } from '../utils/dominantColor';

/**
 * Rasm manbasidan dominant rangni aniqlash hook
 * @param {string|null|undefined} imageSrc - Rasm URL (relative yoki absolute)
 * @returns {{ r: number, g: number, b: number }|null} dominantColor
 */
export const useDominantColor = (imageSrc) => {
  const key = colorImageKey(imageSrc);
  const [color, setColor] = useState(() => (key ? peekDominantColor(key) : null));

  useEffect(() => {
    if (!key) {
      setColor(null);
      return undefined;
    }
    const cached = peekDominantColor(key);
    if (cached) {
      setColor(cached);
      return undefined;
    }
    let live = true;
    const unsub = watchDominantColor(key, (next) => {
      if (live && next) setColor(next);
    });
    getDominantColor(key).then((next) => {
      if (live && next) setColor(next);
    });
    return () => {
      live = false;
      unsub();
    };
  }, [key]);

  return (key && peekDominantColor(key)) || color;
};
