import React, { useCallback, useEffect, useState } from 'react';
import { formatCount } from '../../utils/utils';
import { useAuth } from '../../context/AuthContext';
import { requestOpenAuthModal } from '../../authModalBridge';
import { setReactionRequest } from '../../api/reactionApi';
import { useWishlist } from '../../context/WishlistContext';
import ShareButton from '../ShareButton/ShareButton';
import { formatPostViews, getPostSharePath } from './postFormat';

const ThumbUpIcon = ({ filled }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 15.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z" />
  </svg>
);

const ThumbDownIcon = ({ filled }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 14V2" />
    <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 8.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22h0a3.13 3.13 0 0 1-3-3.88Z" />
  </svg>
);

const SaveIcon = ({ filled }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

const PostActions = ({
  postId,
  channelId,
  shareTitle,
  likes: likesProp = 0,
  dislikes: dislikesProp = 0,
  viewerReaction = null,
  commentsCount = 0,
  views = 0,
  lang = 'uz',
  onReaction,
  onOpenComments,
  layout = 'card',
}) => {
  const { isLoggedIn } = useAuth();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const saved = postId != null && isInWishlist(postId, 'post');
  const [likes, setLikes] = useState(Number(likesProp) || 0);
  const [dislikes, setDislikes] = useState(Number(dislikesProp) || 0);
  const [reaction, setReaction] = useState(viewerReaction === 'like' || viewerReaction === 'dislike' ? viewerReaction : 'none');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setLikes(Number(likesProp) || 0);
    setDislikes(Number(dislikesProp) || 0);
    setReaction(viewerReaction === 'like' || viewerReaction === 'dislike' ? viewerReaction : 'none');
  }, [postId, likesProp, dislikesProp, viewerReaction]);

    const applyServer = useCallback(
    (item) => {
      if (!item) return;
      if (item.likes != null) setLikes(Number(item.likes) || 0);
      if (item.dislikes != null) setDislikes(Number(item.dislikes) || 0);
      setReaction(item.viewerReaction === 'like' || item.viewerReaction === 'dislike' ? item.viewerReaction : 'none');
      onReaction?.(item);
    },
    [onReaction]
  );

  const sendReaction = useCallback(
    async (next) => {
      if (!isLoggedIn) {
        requestOpenAuthModal('register');
        return;
      }
      if (pending || postId == null) return;

      const prev = { likes, dislikes, reaction };
      const goingTo = reaction === next ? 'none' : next;
      setLikes((count) => count + (goingTo === 'like' ? 1 : 0) - (reaction === 'like' ? 1 : 0));
      setDislikes((count) => count + (goingTo === 'dislike' ? 1 : 0) - (reaction === 'dislike' ? 1 : 0));
      setReaction(goingTo);
      setPending(true);
      try {
        const data = await setReactionRequest({
          id: postId,
          type: 'post',
          value: goingTo,
        });
        applyServer({
          likes: data?.targetCounts?.likes,
          dislikes: data?.targetCounts?.dislikes,
          viewerReaction: goingTo === 'none' ? null : goingTo,
        });
      } catch (error) {
        setLikes(prev.likes);
        setDislikes(prev.dislikes);
        setReaction(prev.reaction);
        if (error?.status === 401) requestOpenAuthModal('login');
      } finally {
        setPending(false);
      }
    },
    [isLoggedIn, pending, postId, likes, dislikes, reaction, applyServer]
  );

  const sharePath = getPostSharePath(channelId, postId);

  const likeButton = (
    <button
      type="button"
      className={`channel-post-vote${reaction === 'like' ? ' is-active' : ''}`}
      aria-label="Like"
      aria-pressed={reaction === 'like'}
      disabled={pending}
      onClick={() => sendReaction('like')}
    >
      <ThumbUpIcon filled={reaction === 'like'} />
      <span>{formatCount(likes)}</span>
    </button>
  );

  const shareControl = sharePath ? (
    <ShareButton
      movie={{ id: postId, title: shareTitle || '' }}
      contentKind={postId != null ? 'post' : ''}
      sharePath={sharePath}
      icon="send"
      dropdownInPortal
      className="channel-post-share-wrap"
      buttonClassName="channel-post-share"
    />
  ) : null;

  if (layout === 'viewer') {
    return (
      <footer className="channel-post-actions channel-post-actions--viewer">
        <div className="channel-post-stats">
          {likeButton}
          <button
            type="button"
            className={`channel-post-vote${reaction === 'dislike' ? ' is-active' : ''}`}
            aria-label="Dislike"
            aria-pressed={reaction === 'dislike'}
            disabled={pending}
            onClick={() => sendReaction('dislike')}
          >
            <ThumbDownIcon filled={reaction === 'dislike'} />
            <span>{formatCount(dislikes)}</span>
          </button>
          <button type="button" className="channel-post-stat" onClick={onOpenComments}>
            <i className="fa-regular fa-comment" aria-hidden="true" />
            {formatCount(commentsCount)}
          </button>
          <span className="channel-post-stat">
            <i className="fa-regular fa-eye" aria-hidden="true" />
            {formatPostViews(views, lang)}
          </span>
        </div>
        <div className="channel-post-viewer-end">
          {shareControl}
          <button
            type="button"
            className={`channel-post-save${saved ? ' is-active' : ''}`}
            aria-label="Save"
            aria-pressed={saved}
            onClick={() => {
              if (postId == null) return;
              toggleWishlist(postId, 'post');
            }}
          >
            <SaveIcon filled={saved} />
          </button>
        </div>
      </footer>
    );
  }

  return (
    <footer className="channel-post-actions">
      <div className="channel-post-stats">
        <div className="channel-post-votes">
          {likeButton}
          <button
            type="button"
            className={`channel-post-vote${reaction === 'dislike' ? ' is-active' : ''}`}
            aria-label="Dislike"
            aria-pressed={reaction === 'dislike'}
            disabled={pending}
            onClick={() => sendReaction('dislike')}
          >
            <ThumbDownIcon filled={reaction === 'dislike'} />
            <span>{formatCount(dislikes)}</span>
          </button>
        </div>
        <button type="button" className="channel-post-stat" onClick={onOpenComments}>
          <i className="fa-regular fa-comment" aria-hidden="true" />
          {formatCount(commentsCount)}
        </button>
        <span className="channel-post-stat">
          <i className="fa-regular fa-eye" aria-hidden="true" />
          {formatPostViews(views, lang)}
        </span>
        {shareControl}
      </div>
      <button
        type="button"
        className={`channel-post-save${saved ? ' is-active' : ''}`}
        aria-label="Save"
        aria-pressed={saved}
        onClick={() => {
          if (postId == null) return;
          toggleWishlist(postId, 'post');
        }}
      >
        <SaveIcon filled={saved} />
      </button>
    </footer>
  );
};

export default PostActions;
