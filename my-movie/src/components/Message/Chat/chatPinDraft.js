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

export const shareKindOf = (card) => String(card?.kind || '').trim();

export const isShareQuote = (card) => {
  const kind = shareKindOf(card);
  return kind === 'movie' || kind === 'clip' || kind === 'concert' || kind === 'music' || kind === 'album' || kind === 'musicMix' || kind === 'clipMix';
};

export const isWideShareQuote = (card) => {
  const kind = shareKindOf(card);
  return kind === 'clip' || kind === 'concert';
};

const withWideQuote = (video, wide) => {
  if (!video) return video;
  return wide ? { ...video, wide: true } : video;
};

export const shareLabelOf = (card, lang = 'uz') => {
  const ru = lang === 'ru';
  const kind = shareKindOf(card);
  if (kind === 'movie') return ru ? 'Кино' : 'Kino';
  if (kind === 'clip') return ru ? 'Клип' : 'Klip';
  if (kind === 'concert') return ru ? 'Концерт' : 'Konsert';
  if (kind === 'music') return ru ? 'Музыка' : 'Musiqa';
  if (kind === 'album') return ru ? 'Альбом' : 'Albom';
  if (kind === 'musicMix' || kind === 'clipMix') return ru ? 'Микс' : 'Mix';
  return '';
};

export const quoteVideoOf = (source, replyTo) => {
  const wide = isWideShareQuote(source?.contentShare) || replyTo?.video?.wide === true;
  const live = source?.video;
  if (live?.url || live?.still || live?.poster) return withWideQuote(live, wide);
  if (replyTo?.video?.url || replyTo?.video?.still || replyTo?.video?.poster) {
    return withWideQuote(replyTo.video, wide);
  }
  const poster = sharePosterOf(source?.contentShare);
  return poster ? withWideQuote({ poster }, wide) : null;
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
                : isShareQuote(item.contentShare)
                  ? {
                    kind: shareKindOf(item.contentShare),
                    ...(moviePoster ? { media: moviePoster } : {}),
                    text: shareLabelOf(item.contentShare, lang),
                  }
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
