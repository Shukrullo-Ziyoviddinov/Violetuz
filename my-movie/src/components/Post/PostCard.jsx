import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MovieComments from '../MovieDetail/MovieComments';
import PostActions from './PostActions';
import PostHeader from './PostHeader';
import PostMediaGrid from './PostMediaGrid';
import PostMediaModal from './PostMediaModal';
import PostText from './PostText';
import usePostView from './usePostView';
import { getPostSharePath } from './postFormat';
import './PostCard.css';

const CARD_NAV_IGNORE = '.channel-post-media, .channel-post-actions, .channel-post-more, .channel-post-menu-wrap';

const PostCard = ({
  post,
  channel,
  lang,
  highlighted = false,
  className = '',
  navigateOnBody = false,
}) => {
  const navigate = useNavigate();
  const commentsRef = useRef(null);
  const cardRef = useRef(null);
  const [commentsCount, setCommentsCount] = useState(Number(post?.commentsCount) || 0);
  const [mediaIndex, setMediaIndex] = useState(null);
  const [mediaOrigin, setMediaOrigin] = useState(null);
  const { viewCount, markSeen } = usePostView(post?.id, cardRef);
  const path = getPostSharePath(channel?.id, post?.id);

  if (!post) return null;

  const openComments = () => {
    markSeen();
    commentsRef.current?.openModal();
  };

  const goToChannel = () => {
    if (path) navigate(path);
  };

  return (
    <article
      className={`channel-post-card${highlighted ? ' is-shared-focus' : ''}${className ? ` ${className}` : ''}`}
      ref={cardRef}
      id={post.id != null ? `channel-post-${post.id}` : undefined}
      onClick={
        navigateOnBody
          ? (event) => {
              if (event.target.closest(CARD_NAV_IGNORE)) return;
              goToChannel();
            }
          : undefined
      }
    >
      <PostHeader
        channel={channel}
        createdAt={post.createdAt}
        lang={lang}
        postId={post.id}
        channelId={channel?.id}
        shareTitle={post.text}
      />
      <PostText
        text={post.text}
        hasMedia={Array.isArray(post.media) && post.media.some((item) => item?.url)}
      />
      <PostMediaGrid
        media={post.media}
        postId={post.id}
        onOpen={(index, origin) => {
          markSeen();
          setMediaOrigin(origin || null);
          setMediaIndex(index);
        }}
      />
      <PostActions
        postId={post.id}
        channelId={channel?.id}
        shareTitle={post.text}
        likes={post.likes}
        dislikes={post.dislikes}
        viewerReaction={post.viewerReaction}
        commentsCount={commentsCount}
        views={viewCount}
        lang={lang}
        onOpenComments={openComments}
      />
      <PostMediaModal
        open={mediaIndex != null}
        index={mediaIndex || 0}
        media={post.media}
        post={post}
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
        movieId={post.id}
        targetType="post"
        modalOnly
        onCountChange={setCommentsCount}
      />
    </article>
  );
};

export default PostCard;
