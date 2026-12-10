import { useState, useEffect } from 'react';
import { colorImageKey, getDominantColor, peekDominantColor } from '../utils/dominantColor';

/**
 * Rasm manbasidan dominant rangni aniqlash hook
 * @param {string|null|undefined} imageSrc - Rasm URL (relative yoki absolute)
 * @returns {{ r: number, g: number, b: number }|null} dominantColor
 */
export const useDominantColor = (imageSrc) => {
  const key = colorImageKey(imageSrc);
  const [dominantColor, setDominantColor] = useState(() => (key ? peekDominantColor(key) : null));

  useEffect(() => {
    if (!key) {
      setDominantColor(null);
      return undefined;
    }
    const cached = peekDominantColor(key);
    if (cached) {
      setDominantColor(cached);
      return undefined;
    }
    let cancelled = false;
    getDominantColor(key).then((color) => {
      if (!cancelled && color) setDominantColor(color);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return dominantColor;
};
