/**
 * Eng yaqin vertikal scroll konteynerini topadi (masalan .navbar-search-modal-inner,
 * .chanel-search-panel, .chanel-search-mobile-sheet, .shorts-music-modal-content).
 * Oddiy sahifa scrolli uchun null (viewport) qaytaradi.
 */
export function findNearestScrollRoot(node) {
  if (typeof window === 'undefined' || !node) return null;
  let parent = node.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent);
    const overflowY = style?.overflowY || style?.overflow || '';
    if (/(auto|scroll|overlay)/.test(overflowY)) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}
