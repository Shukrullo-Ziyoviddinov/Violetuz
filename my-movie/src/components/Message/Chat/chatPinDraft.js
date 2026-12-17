const stored = (value) => {
  const url = String(value || '').trim();
  return url && !url.startsWith('blob:') ? url : '';
};

const firstStored = (list, pick) => (Array.isArray(list) ? list : [])
  .map((entry) => stored(pick(entry)))
  .find(Boolean) || '';

export const sharePosterOf = (card) => {
  const poster = card?.poster;
  if (typeof poster === 'string') return stored(poster);
  return stored(poster?.uz) || stored(poster?.ru);
};

export const quoteVideoOf = (source, replyTo) => {
  const live = source?.video;
  if (live?.url || live?.still || live?.poster) return live;
  if (replyTo?.video?.url || replyTo?.video?.still || replyTo?.video?.poster) return replyTo.video;
  const poster = sharePosterOf(source?.contentShare);
  return poster ? { poster } : null;
};

export const pinDraftOf = (item, lang = 'uz') => {
  if (!item?.id) return null;
  const ru = lang === 'ru';
  const photos = item.photos;
  const clips = item.clips;
  const video = item.video;
  const photo = firstStored(photos, (entry) => entry?.url || entry);
  const poster = firstStored(clips, (entry) => entry?.poster);
  const still = stored(video?.poster) || String(video?.still || '').trim();
  const moviePoster = sharePosterOf(item.contentShare);
  const draft = photo
    ? { kind: 'photo', media: photo, text: ru ? 'Фото' : 'Rasm' }
    : poster
      ? { kind: 'video', media: poster, text: ru ? 'Видео' : 'Video' }
      : (still || video?.url)
        ? { kind: 'note', ...(still ? { media: still } : {}), text: ru ? 'Видеосообщение' : 'Video xabar' }
        : item.voice?.duration
          ? { kind: 'voice', text: ru ? 'Голосовое сообщение' : 'Ovozli xabar' }
          : item.gif
            ? { kind: 'gif', text: 'GIF' }
            : item.sticker
              ? { kind: 'sticker', text: ru ? 'Стикер' : 'Stiker' }
              : item.animationId
                ? { kind: 'anim', text: ru ? 'Анимация' : 'Animatsiya' }
                : String(item.contentShare?.kind || '').trim() === 'movie'
                  ? { kind: 'movie', ...(moviePoster ? { media: moviePoster } : {}), text: ru ? 'Кино' : 'Kino' }
                  : { kind: 'text', text: String(item.text || '') };
  return {
    id: item.id,
    kind: draft.kind,
    text: draft.text,
    animated: item.animated === true,
    ...(item.animationId ? { animationId: item.animationId } : {}),
    ...(item.gif ? { gif: item.gif } : {}),
    ...(item.sticker ? { sticker: item.sticker } : {}),
    ...(draft.media ? { media: draft.media } : {}),
    at: item.pinnedAt || item.at || new Date().toISOString(),
  };
};
