import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MovieComments from '../../../MovieDetail/MovieComments';
import PostHeader from '../../../Post/PostHeader';
import PostMediaGrid from '../../../Post/PostMediaGrid';
import PostMediaModal from '../../../Post/PostMediaModal';
import PostText from '../../../Post/PostText';
import usePostView from '../../../Post/usePostView';
import { useCachedMediaList, useCachedMediaSrc } from './contentShareMediaCache';
import '../../../Post/PostCard.css';
import './ChatPostShareCard.css';

const ChatPostShareCard = ({ card, lang = 'uz' }) => {
  const navigate = useNavigate();
  const commentsRef = useRef(null);
  const cardRef = useRef(null);
  const postData = card?.post || null;
  const postId = postData?.id ?? card?.id;
  const rawMedia = useMemo(
    () => (Array.isArray(postData?.media) ? postData.media.filter((item) => item?.url) : []),
    [postData?.media]
  );
  const rawPreviewUrls = useMemo(
    () => rawMedia.map((item) => (item.type === 'video' ? item.thumbnail : item.url) || ''),
    [rawMedia]
  );
  const cachedPreviews = useCachedMediaList(rawPreviewUrls);
  const rawAvatar = String(postData?.channel?.avatar || '').trim();
  const { src: cachedAvatar } = useCachedMediaSrc(rawAvatar);

  const [commentsCount, setCommentsCount] = useState(Number(postData?.commentsCount) || 0);
  const [mediaIndex, setMediaIndex] = useState(null);
  const [mediaOrigin, setMediaOrigin] = useState(null);
  const { viewCount, markSeen } = usePostView(postId, cardRef);

  const cachedMedia = useMemo(() => (
    rawMedia.map((item, index) => {
      const hit = cachedPreviews[index];
      if (!hit) return item;
      return item.type === 'video'
        ? { ...item, thumbnail: hit }
        : { ...item, url: hit };
    })
  ), [rawMedia, cachedPreviews]);

  const channel = useMemo(() => {
    const base = postData?.channel;
    if (!base) return null;
    return cachedAvatar ? { ...base, avatar: cachedAvatar } : base;
  }, [postData?.channel, cachedAvatar]);

  const path = String(card?.path || '').trim();
  if (!postData || !postId) return null;

  const openComments = () => {
    markSeen();
    commentsRef.current?.openModal();
  };

  return (
    <>
      <article
        ref={cardRef}
        className="channel-post-card chat-post-share"
        onClick={(event) => {
          if (event.target.closest('.channel-post-media')) return;
          if (path) navigate(path);
        }}
      >
        <PostHeader
          channel={channel}
          createdAt={postData.createdAt}
          lang={lang}
          hideMenu
        />
        <PostText
          text={postData.text}
          hasMedia={cachedMedia.length > 0}
        />
        <PostMediaGrid
          media={cachedMedia}
          postId={postId}
          onOpen={(index, origin) => {
            markSeen();
            setMediaOrigin(origin || null);
            setMediaIndex(index);
          }}
        />
      </article>
      <div
        onPointerDown={(event) => event.stopPropagation()}
        onPointerMove={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <PostMediaModal
          open={mediaIndex != null}
          index={mediaIndex || 0}
          media={cachedMedia}
          post={{ ...postData, id: postId }}
          channel={channel}
          lang={lang}
          commentsCount={commentsCount}
          views={viewCount}
          origin={mediaOrigin}
          onIndexChange={setMediaIndex}
          onOpenComments={openComments}
          onClose={() => {
            setMediaIndex(null);
            setMediaOrigin(null);
          }}
        />
        <MovieComments
          ref={commentsRef}
          movieId={postId}
          targetType="post"
          modalOnly
          onCountChange={setCommentsCount}
        />
      </div>
    </>
  );
};

export default ChatPostShareCard;
