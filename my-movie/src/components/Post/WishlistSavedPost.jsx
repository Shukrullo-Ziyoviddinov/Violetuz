import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { fetchChannelById } from '../../api/channelsApi';
import MovieComments from '../MovieDetail/MovieComments';
import PostHeader from './PostHeader';
import PostMediaGrid from './PostMediaGrid';
import PostMediaModal from './PostMediaModal';
import PostText from './PostText';
import PostCardSkeleton from './PostCardSkeleton';
import { getPostSharePath } from './postFormat';
import './PostCard.css';
import './WishlistSavedPost.css';

const SaveIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

const WishlistSavedPost = ({ post, lang, onUnsave }) => {
  const navigate = useNavigate();
  const commentsRef = useRef(null);
  const channelId = String(post?.channelId || '').trim();
  const path = getPostSharePath(channelId, post?.id);
  const [commentsCount, setCommentsCount] = useState(Number(post?.commentsCount) || 0);
  const [mediaIndex, setMediaIndex] = useState(null);
  const [mediaOrigin, setMediaOrigin] = useState(null);
  const { data: channel, isLoading } = useQuery({
    queryKey: ['channel', channelId],
    queryFn: () => fetchChannelById(channelId),
    enabled: Boolean(channelId),
  });

  if (!post) return null;
  if (isLoading) return <PostCardSkeleton layout="wishlist" />;

  const goToChannel = () => {
    if (path) navigate(path);
  };

  const openComments = () => {
    commentsRef.current?.openModal();
  };

  return (
    <article
      className="channel-post-card wishlist-saved-post"
      onClick={(event) => {
        if (event.target.closest('.channel-post-media, .channel-post-save, .channel-post-more')) return;
        goToChannel();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          goToChannel();
        }
      }}
    >
      <PostHeader
        channel={channel || { id: channelId, name: channelId }}
        createdAt={post.createdAt}
        lang={lang}
        hideMenu
        endSlot={(
          <button
            type="button"
            className="channel-post-save is-active"
            aria-label="Sevimlilardan olib tashlash"
            onClick={(event) => {
              event.stopPropagation();
              onUnsave?.(post.id);
            }}
          >
            <SaveIcon />
          </button>
        )}
      />
      <PostText
        text={post.text}
        hasMedia={Array.isArray(post.media) && post.media.some((item) => item?.url)}
      />
      <PostMediaGrid
        media={post.media}
        postId={post.id}
        onOpen={(index, origin) => {
          setMediaOrigin(origin || null);
          setMediaIndex(index);
        }}
      />
      <PostMediaModal
        open={mediaIndex != null}
        index={mediaIndex || 0}
        media={post.media}
        post={post}
        channel={channel || { id: channelId, name: channelId }}
        lang={lang}
        commentsCount={commentsCount}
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
        movieId={post.id}
        targetType="post"
        modalOnly
        onCountChange={setCommentsCount}
      />
    </article>
  );
};

export default WishlistSavedPost;
