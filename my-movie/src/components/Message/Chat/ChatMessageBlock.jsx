import React, { useEffect, useRef, useState } from 'react';
import { emojiMotion, emojiMotionId, emojiOnlyCount } from './chatEmojis';
import ChatLottie from './ChatLottie';
import ChatGif from './ChatGif';
import ChatTgs from './ChatTgs';
import ChatVideoNote from './ChatVideoNote';
import VoiceMessageCard from './Microphone/VoiceMessageCard';
import ChatPhotoFan from './ChatPhotoFan';
import ChatClipFan from './ChatClipFan';
import ChatLinkText from './Link/ChatLinkText';
import GroupShareCard from '../GroupChat/GroupShareCard';
import ChatContentCard from './ContentShare/ChatContentCard';
import { useCachedMediaList, useCachedMediaSrc } from './ContentShare/contentShareMediaCache';

const PLAY_MS = 1800;

const SoloEmoji = ({ text, held = false }) => {
  const [token, setToken] = useState(0);
  const timerRef = useRef(null);
  const startRef = useRef(null);
  const motionId = emojiMotionId(text);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  useEffect(() => {
    if (!held) return undefined;
    window.clearTimeout(timerRef.current);
    setToken(0);
    return undefined;
  }, [held]);

  const stop = () => {
    window.clearTimeout(timerRef.current);
    setToken(0);
  };

  const press = (event) => {
    if (!motionId || (event.button != null && event.button !== 0)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    startRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    window.clearTimeout(timerRef.current);
    setToken((current) => current + 1);
    timerRef.current = window.setTimeout(() => setToken(0), PLAY_MS);
  };

  const move = (event) => {
    if (!startRef.current || event.pointerId !== startRef.current.id) return;
    const distance = Math.hypot(event.clientX - startRef.current.x, event.clientY - startRef.current.y);
    if (distance <= 12) return;
    startRef.current = null;
    stop();
  };

  return (
    <span
      className={`chat-block-text chat-emoji-solo${token ? ' is-playing' : ''}`}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={() => { startRef.current = null; }}
      onPointerCancel={stop}
    >
      <span className="chat-emoji-still">{text}</span>
      {token ? (
        <img key={token} className="chat-emoji-motion" src={emojiMotion(motionId)} alt="" draggable="false" onError={stop} />
      ) : null}
    </span>
  );
};

const LoopEmoji = ({ text }) => {
  const motionId = emojiMotionId(text);
  if (!motionId) return <span className="chat-block-text">{text}</span>;
  return <img className="chat-anim" src={emojiMotion(motionId)} alt={text} draggable="false" />;
};

const mixCoverList = (video) => {
  const list = (Array.isArray(video?.covers) ? video.covers : [])
    .map((src) => String(src || '').trim())
    .filter(Boolean)
    .slice(0, 4);
  if (list.length) return list;
  const poster = String(video?.poster || '').trim();
  return poster ? [poster] : [];
};

const ChatReplyVideo = ({ video, draft = false }) => {
  const nodeRef = useRef(null);
  const still = String(video?.still || '').trim();
  const remote = String(video?.playback || video?.url || '').trim();
  const poster = String(video?.poster || '').trim();
  const mix = video?.mix === 'klip' || video?.mix === 'clip' ? 'klip' : video?.mix === 'music' ? 'music' : '';
  const rawMixCovers = mix ? mixCoverList(video) : [];
  const cachedMixCovers = useCachedMediaList(rawMixCovers);
  const mixCovers = cachedMixCovers.length ? cachedMixCovers : rawMixCovers;
  const staticFrame = video?.staticFrame === true;
  const { src: cachedStatic } = useCachedMediaSrc(staticFrame ? remote : '', { isVideo: true, passive: true });
  const { src: cachedPoster } = useCachedMediaSrc(!staticFrame && !remote && poster ? poster : '');
  const image = (staticFrame && cachedStatic) || still || (!remote ? (cachedPoster || poster) : '');
  const source = !remote || remote.startsWith('blob:') || remote.includes('#')
    ? remote
    : `${remote}#t=${Math.max(0.25, Number(video?.start) || 0).toFixed(1)}`;

  useEffect(() => {
    const node = nodeRef.current;
    if (!node || image || staticFrame) return undefined;
    let gone = false;
    node.muted = true;
    node.defaultMuted = true;
    const stop = () => {
      if (!gone) node.pause();
    };
    const pending = node.play();
    if (pending && typeof pending.then === 'function') pending.then(() => {
      if (typeof node.requestVideoFrameCallback === 'function') node.requestVideoFrameCallback(stop);
      else window.setTimeout(stop, 240);
    }).catch(() => {});
    else window.setTimeout(stop, 240);
    return () => {
      gone = true;
      node.pause();
    };
  }, [image, source, staticFrame]);

  if (mixCovers.length) {
    const count = Math.max(mixCovers.length, 1);
    return (
      <span
        className={`chat-reply-video is-wide is-mix is-mix-${mix}${draft ? ' is-draft' : ''} chat-reply-mix--${count}`}
        style={{ '--mix-cover-count': count }}
      >
        {mixCovers.map((src, index) => (
          <img key={`${src}-${index}`} src={src} alt="" style={{ '--mix-cover-index': index }} />
        ))}
      </span>
    );
  }

  return (
    <span className={`chat-reply-video${draft ? ' is-draft' : ''}${video?.wide ? ' is-wide' : ''}`}>
      {image ? <img src={image} alt="" /> : source ? (
        <video
          ref={nodeRef}
          src={source}
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={staticFrame ? (event) => {
            const node = event.currentTarget;
            try {
              node.currentTime = 0.2;
            } catch {
              // seek blocked
            }
            node.pause();
          } : undefined}
          onPlay={staticFrame ? (event) => {
            event.currentTarget.pause();
          } : undefined}
        />
      ) : null}
    </span>
  );
};

const ChatMessageBlock = ({
  text,
  mine,
  held = false,
  status = null,
  quote = '',
  replyId = '',
  animated = false,
  animationId = '',
  gif = '',
  sticker = '',
  photos = null,
  clips = null,
  localPhotos = null,
  photoCaching = false,
  video = null,
  voice = null,
  voiceId = '',
  uploading = false,
  failed = false,
  progress = 0,
  downloadProgress = null,
  onCancelUpload,
  onDownload,
  onOpen,
  onOpenPhoto,
  onOpenClip,
  senderName = '',
  lang = 'uz',
  quoteAnimated = false,
  quoteAnimationId = '',
  quoteGif = '',
  quoteSticker = '',
  quoteVideo = null,
  quotePhotos = null,
  quoteClips = null,
  link = null,
  groupShare = null,
  contentShare = null,
  onOpenLinkImage,
  fetchUrl = '',
}) => {
  const clipList = (Array.isArray(clips) ? clips : []).filter((item) => item?.poster || item?.url);
  const mineClips = clipList.length > 0;
  const remotePhotos = Array.isArray(photos) ? photos.filter(Boolean) : [];
  const savedPhotos = Array.isArray(localPhotos) ? localPhotos.filter(Boolean) : [];
  const photoList = savedPhotos.length ? savedPhotos : (photoCaching ? [] : remotePhotos);
  const minePhotos = !mineClips && (remotePhotos.length > 0 || savedPhotos.length > 0);
  const mineVideo = Boolean(video?.url) && !minePhotos && !mineClips;
  const mineGif = Boolean(gif) && !mineVideo && !minePhotos && !mineClips;
  const mineSticker = Boolean(sticker) && !mineGif && !mineVideo && !minePhotos && !mineClips;
  const mineGroupShare = Boolean(groupShare?.slug && groupShare?.name)
    && !voice?.duration && !mineSticker && !mineGif && !mineVideo && !minePhotos && !mineClips;
  const mineContentShare = Boolean(contentShare?.kind)
    && !mineGroupShare && !voice?.duration && !mineSticker && !mineGif && !mineVideo && !minePhotos && !mineClips;
  const quoteClipList = (Array.isArray(quoteClips) ? quoteClips : []).filter((item) => item?.poster || item?.url);
  const quoteVideoOn = !quoteClipList.length && Boolean(quoteVideo?.url || quoteVideo?.still || quoteVideo?.poster || (Array.isArray(quoteVideo?.covers) && quoteVideo.covers.length));
  const quotePhotoList = quoteClipList.length ? [] : (Array.isArray(quotePhotos) ? quotePhotos : []).map((item) => String(item || '').trim()).filter(Boolean);
  const quoteGifOn = Boolean(quoteGif) && !quoteVideoOn && !quotePhotoList.length && !quoteClipList.length;
  const quoteStickerOn = Boolean(quoteSticker) && !quoteGifOn && !quoteVideoOn && !quotePhotoList.length && !quoteClipList.length;
  const mineAnim = Boolean(animationId) && !mineSticker;
  const quoteAnim = Boolean(quoteAnimationId) && !quoteStickerOn;
  const emojiCount = mineGif || mineSticker || mineContentShare || mineGroupShare ? 0 : (mineAnim || animated ? 1 : emojiOnlyCount(text));
  const quoteEmoji = quoteGifOn || quoteStickerOn || quoteVideoOn || quotePhotoList.length || quoteClipList.length ? 0 : (quoteAnim || quoteAnimated ? 1 : emojiOnlyCount(quote));
  const emojiClass = `${voice?.duration ? ' is-voice' : ''}${mineClips ? ' is-clips' : ''}${minePhotos ? ' is-photos' : ''}${mineVideo ? ' is-video' : ''}${mineGif ? ' is-gif' : ''}${mineSticker ? ' is-sticker is-emoji is-anim' : ''}${mineGroupShare ? ' is-group-share' : ''}${mineContentShare ? ' is-content-share' : ''}${link?.url ? ' is-link' : ''}${emojiCount > 1 ? ' is-emoji is-emoji-row' : emojiCount === 1 ? ' is-emoji' : ''}${!mineGif && !mineSticker && !mineVideo && !minePhotos && !mineClips && (mineAnim || animated) ? ' is-anim' : ''}`;
  const quoteClass = `${quoteClipList.length ? ' is-clips' : ''}${quoteVideoOn ? ' is-video' : ''}${quotePhotoList.length ? ' is-photos' : ''}${quoteGifOn ? ' is-gif' : ''}${quoteStickerOn ? ' is-anim' : ''}${quoteEmoji > 1 ? ' is-emoji-quote is-emoji-row' : quoteEmoji === 1 ? ' is-emoji-quote' : ''}${!quoteGifOn && !quoteStickerOn && !quoteVideoOn && !quotePhotoList.length && !quoteClipList.length && (quoteAnim || quoteAnimated) ? ' is-anim' : ''}`;
  return (
    <div className={`chat-block${mine ? ' is-mine' : ''}${status ? ' has-status' : ''}${quote ? ' has-quote' : ''}${emojiClass}`}>
      {quote ? (
        <button
          type="button"
          className={`chat-reply-quote${quoteClass}`}
          data-reply-id={replyId || undefined}
        >
          <span className="chat-reply-film" aria-hidden="true" />
          <span className="chat-reply-quote-text">
            {quoteClipList.length ? <ChatClipFan clips={quoteClipList} compact /> : quoteVideoOn ? <ChatReplyVideo video={quoteVideo} /> : quotePhotoList.length ? <ChatPhotoFan photos={quotePhotoList} compact /> : quoteGifOn ? <ChatGif file={quoteGif} fit max={106} label={quote} /> : quoteStickerOn ? <ChatTgs file={quoteSticker} className="chat-anim" label={quote} /> : quoteAnim ? <ChatLottie id={quoteAnimationId} className="chat-anim" label={quote} /> : quoteAnimated ? <LoopEmoji text={quote} /> : quote}
          </span>
        </button>
      ) : null}
      <div className="chat-block-main">
        {voice?.duration ? <VoiceMessageCard id={voiceId} duration={voice.duration} url={voice.url} blob={voice.blob} mine={mine} status={status} senderName={senderName} lang={lang} fetchUrl={fetchUrl} /> : mineClips ? <ChatClipFan clips={clipList} onOpen={onOpenClip} /> : minePhotos ? (photoList.length ? <ChatPhotoFan photos={photoList} onOpen={onOpenPhoto} /> : <span className="chat-photo-one is-empty" />) : mineVideo ? (
          <ChatVideoNote
            url={video.playback || (String(video.url || '').startsWith('blob:') ? video.url : '')}
            poster={video.playback || String(video.url || '').startsWith('blob:') ? '' : (video.still || '')}
            preview={!video.playback && !String(video.url || '').startsWith('blob:') && !video.still ? video.url : ''}
            duration={video.duration}
            start={video.start}
            uploading={uploading}
            failed={failed}
            progress={progress}
            fetching={!mine && !video.playback && !String(video.url || '').startsWith('blob:')}
            downloadProgress={downloadProgress}
            onCancel={onCancelUpload}
            onDownload={held ? undefined : onDownload}
            onOpen={onOpen}
          />
        ) : mineGif ? <ChatGif file={gif} fit label={text} /> : mineSticker ? <ChatTgs file={sticker} className="chat-anim" label={text} /> : mineGroupShare ? <GroupShareCard card={groupShare} lang={lang} /> : mineContentShare ? <ChatContentCard card={contentShare} lang={lang} /> : mineAnim ? <ChatLottie id={animationId} className="chat-anim" label={text} /> : animated ? <LoopEmoji text={text} /> : emojiCount === 1 ? <SoloEmoji text={text} held={held} /> : <ChatLinkText text={text} link={link} onOpenImage={onOpenLinkImage} />}
        {voice?.duration ? null : status}
      </div>
    </div>
  );
};

export { ChatReplyVideo };
export default ChatMessageBlock;
