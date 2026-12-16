/**
 * Studio filter helpers.
 * Katalog serverdan keladi (GET /studios) — hardcode yo‘q.
 */

export const getStudioById = (studios, studioId) => {
  if (!studioId || !Array.isArray(studios)) return null;
  return studios.find((studio) => studio.id === studioId) || null;
};

export const movieMatchesStudio = (movie, studioId, studioConfig) => {
  if (!studioId || !movie) return false;
  const key = studioConfig?.filterStudio ?? studioId;
  const keys = Array.isArray(key) ? key : [key];
  const values = Array.isArray(movie.movieStudios) ? movie.movieStudios : [];
  return values.some((value) => keys.some((k) => String(value) === String(k)));
};

export const toStudioImageSrc = (path) => {
  if (!path) return '';
  const slash = path.lastIndexOf('/');
  if (slash < 0) return encodeURI(path);
  return `${path.slice(0, slash + 1)}${encodeURIComponent(path.slice(slash + 1))}`;
};
