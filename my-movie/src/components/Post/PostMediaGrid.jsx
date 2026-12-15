import React from 'react';
import { formatPostDuration, getPostMediaLayout, visibleMediaCount } from './postFormat';

const MediaFallback = () => (
  <span className="channel-post-media-fallback" aria-hidden="true">
    <i className="fa-regular fa-image" />
  </span>
);

const captureOrigin = (node) => {
  const media = node?.querySelector?.('img, video') || node;
  if (!media || typeof media.getBoundingClientRect !== 'function') return null;
  const box = media.getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return null;
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    radius: parseFloat(window.getComputedStyle(media).borderRadius) || 12,
  };
};

const PostMediaTile = ({ item, extraCount = 0, previewOnly = false, onOpen, mediaKey }) => {
  const isVideo = item?.type === 'video';
  const preview = isVideo ? item.thumbnail || item.url : item.url;
  const showExtra = extraCount > 0;

  const inner = (
    <>
      {preview ? (
        isVideo && !item.thumbnail ? (
          <video src={item.url} muted playsInline preload="metadata" />
        ) : (
          <img src={preview} alt="" />
        )
      ) : (
        <MediaFallback />
      )}
      {isVideo && !showExtra ? (
        <span className="channel-post-play" aria-hidden="true">
          <i className="fa-solid fa-play" />
        </span>
      ) : null}
      {isVideo && item.durationSec != null && !showExtra ? (
        <span className="channel-post-duration">{formatPostDuration(item.durationSec)}</span>
      ) : null}
      {showExtra ? <span className="channel-post-extra">+{extraCount}</span> : null}
    </>
  );

  if (previewOnly) {
    return (
      <div
        className={`channel-post-tile${isVideo ? ' is-video' : ' is-image'}`}
        data-post-media={mediaKey || undefined}
      >
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`channel-post-tile${isVideo ? ' is-video' : ' is-image'}`}
      data-post-media={mediaKey || undefined}
      onClick={(event) => onOpen?.(captureOrigin(event.currentTarget))}
    >
      {inner}
    </button>
  );
};

const PostMediaGrid = ({ media = [], previewOnly = false, onOpen, postId }) => {
  const items = Array.isArray(media) ? media.filter((item) => item?.url) : [];
  const layout = getPostMediaLayout(items.length);
  if (layout === 'none') return null;

  const visible = visibleMediaCount(layout);
  const tiles = items.slice(0, visible);
  const extraCount = Math.max(0, items.length - visible);

  return (
    <div
      className={`channel-post-media channel-post-media--${layout}`}
      data-post-media-grid={postId != null ? String(postId) : undefined}
    >
      {tiles.map((item, index) => (
        <PostMediaTile
          key={`${item.type}-${item.url}-${index}`}
          item={item}
          extraCount={index === tiles.length - 1 ? extraCount : 0}
          previewOnly={previewOnly}
          mediaKey={postId != null ? `${postId}:${index}` : undefined}
          onOpen={previewOnly ? undefined : (origin) => onOpen?.(index, origin)}
        />
      ))}
    </div>
  );
};

export default PostMediaGrid;
