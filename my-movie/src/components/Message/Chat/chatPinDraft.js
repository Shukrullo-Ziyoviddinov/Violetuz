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
  return kind === 'movie' || kind === 'trailer' || kind === 'triller' || kind === 'shorts' || kind === 'post' || kind === 'channel' || kind === 'clip' || kind === 'concert' || kind === 'music' || kind === 'album' || kind === 'musicMix' || kind === 'clipMix';
};

export const isWideShareQuote = (card) => {
  const kind = shareKindOf(card);
  if (kind === 'post') {
    const first = Array.isArray(card?.post?.media) ? card.post.media[0] : null;
    return first?.type === 'video';
  }
  return kind === 'trailer' || kind === 'triller' || kind === 'clip' || kind === 'concert' || kind === 'musicMix' || kind === 'clipMix';
};

export const mixQuoteOf = (card) => {
  const kind = shareKindOf(card);
  if (kind === 'clipMix') return 'klip';
  if (kind === 'musicMix') return 'music';
  return '';
};

export const shareCoversOf = (card) => {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(card?.covers) ? card.covers : []) {
    const src = stored(raw);
    if (!src || seen.has(src)) continue;
    seen.add(src);
    out.push(src);
    if (out.length >= 4) break;
  }
  if (!out.length) {
    const poster = sharePosterOf(card);
    if (poster) out.push(poster);
  }
  return out;
};

const withWideQuote = (video, wide) => {
  if (!video) return video;
  return wide ? { ...video, wide: true } : video;
};

export const shareLabelOf = (card, lang = 'uz') => {
  const ru = lang === 'ru';
  const kind = shareKindOf(card);
  if (kind === 'movie') return ru ? 'Кино' : 'Kino';
  if (kind === 'trailer') return ru ? 'Трейлер' : 'Treyler';
  if (kind === 'triller') return ru ? 'За кадром' : 'Parda ortida';
  if (kind === 'shorts') return 'Shorts';
  if (kind === 'post') return ru ? 'Пост' : 'Post';
  if (kind === 'channel') return ru ? 'Канал' : 'Kanal';
  if (kind === 'clip') return ru ? 'Клип' : 'Klip';
  if (kind === 'concert') return ru ? 'Концерт' : 'Konsert';
  if (kind === 'music') return ru ? 'Музыка' : 'Musiqa';
  if (kind === 'album') return ru ? 'Альбом' : 'Albom';
  if (kind === 'musicMix' || kind === 'clipMix') return ru ? 'Микс' : 'Mix';
  return '';
};

export const quoteVideoOf = (source, replyTo) => {
  const card = source?.contentShare;
  const mix = mixQuoteOf(card) || (replyTo?.video?.mix === 'klip' || replyTo?.video?.mix === 'clip' ? 'klip' : replyTo?.video?.mix === 'music' ? 'music' : '');
  const covers = shareCoversOf(card);
  const fromReply = (Array.isArray(replyTo?.video?.covers) ? replyTo.video.covers : [])
    .map((src) => stored(src))
    .filter(Boolean)
    .slice(0, 4);
  const imgs = covers.length ? covers : fromReply;
  const wide = isWideShareQuote(card) || replyTo?.video?.wide === true || Boolean(mix);
  const paint = (video) => {
    const next = withWideQuote(video, wide);
    if (!mix && !imgs.length) return next;
    return {
      ...next,
      ...(imgs.length ? { covers: imgs } : {}),
      ...(mix ? { mix } : {}),
    };
  };
  const live = source?.video;
  if (live?.url || live?.still || live?.poster) return paint(live);
  if (replyTo?.video?.url || replyTo?.video?.still || replyTo?.video?.poster || imgs.length) {
    const rawPoster = String(replyTo?.video?.poster || '').trim();
    const shortVideo = shareKindOf(card) === 'shorts' || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(rawPoster);
    const fallback = replyTo?.video && (replyTo.video.url || replyTo.video.still || replyTo.video.poster)
      ? (shortVideo
        ? { url: replyTo.video.url || rawPoster, staticFrame: true }
        : replyTo.video)
      : { poster: imgs[0] || sharePosterOf(card) };
    return paint(fallback);
  }
  const poster = sharePosterOf(card) || imgs[0] || '';
  if (shareKindOf(card) === 'post') {
    const first = Array.isArray(card?.post?.media) ? card.post.media[0] : null;
    if (!first?.url) return null;
    if (first.type === 'video') {
      return first.thumbnail
        ? paint({ poster: first.thumbnail })
        : paint({ url: first.url, staticFrame: true });
    }
    return paint({ poster: first.url });
  }
  if (!poster) return null;
  if (shareKindOf(card) === 'shorts') return paint({ url: poster, staticFrame: true });
  return paint({ poster });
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
  const groupAvatar = stored(item.groupShare?.avatar);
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
                  : (item.groupShare?.name || item.groupShare?.slug)
                    ? {
                      kind: 'group',
                      ...(groupAvatar ? { media: groupAvatar } : {}),
                      text: ru ? 'Группа' : 'Guruh',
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
