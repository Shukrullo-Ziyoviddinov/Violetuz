import React from 'react';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import './PostCard.css';
import './WishlistSavedPost.css';

const PostCardSkeleton = ({ layout = 'feed', className = '' }) => {
  const isWishlist = layout === 'wishlist';

  return (
    <article
      className={`channel-post-card is-skeleton${isWishlist ? ' wishlist-saved-post' : ''}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <header className="channel-post-header">
        <div className="channel-post-identity">
          <SkeletonLoader variant="channel-post-avatar" />
          <div className="channel-post-meta">
            <SkeletonLoader variant="channel-post-name" />
            <SkeletonLoader variant="channel-post-time" />
          </div>
        </div>
        {isWishlist ? <SkeletonLoader variant="channel-post-save" /> : null}
      </header>
      <div className="channel-post-body">
        <SkeletonLoader variant="channel-post-text" className="channel-post-text" />
        <SkeletonLoader variant="channel-post-text-short" className="channel-post-text" />
      </div>
      <div className="channel-post-media channel-post-media--single">
        <div className="channel-post-tile">
          <SkeletonLoader variant="channel-post-tile" />
        </div>
      </div>
      {isWishlist ? null : (
        <footer className="channel-post-actions">
          <div className="channel-post-stats">
            <SkeletonLoader variant="channel-post-action" count={4} />
          </div>
        </footer>
      )}
    </article>
  );
};

export default PostCardSkeleton;
