import React, { useState } from 'react';
import VideoPlayerControls from '../VideoPlayerControls/VideoPlayerControls';
import { formatPostDuration, getPostMediaLayout, visibleMediaCount } from './postFormat';

const MediaFallback = () => (
  <span className="channel-post-media-fallback" aria-hidden="true">
    <i className="fa-regular fa-image" />
  </span>
);

const PostMediaTile = ({ item, extraCount = 0, onEngage, previewOnly = false }) => {
  const [playing, setPlaying] = useState(false);
  const isVideo = item?.type === 'video';
  const preview = isVideo ? item.thumbnail || item.url : item.url;
  const showExtra = extraCount > 0;

  if (!previewOnly && isVideo && playing) {
    return (
      <div
        className="channel-post-tile is-video is-playing"
        onClick={(event) => event.stopPropagation()}
      >
        <VideoPlayerControls
          src={item.url}
          poster={item.thumbnail || ''}
          autoPlay
          objectFit="cover"
          className="channel-post-player"
          resetKey={item.url}
        />
      </div>
    );
  }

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
      <div className={`channel-post-tile${isVideo ? ' is-video' : ' is-image'}`}>
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`channel-post-tile${isVideo ? ' is-video' : ' is-image'}`}
      onClick={() => {
        onEngage?.();
        if (isVideo) setPlaying(true);
      }}
    >
      {inner}
    </button>
  );
};

const PostMediaGrid = ({ media = [], onEngage, previewOnly = false }) => {
  const items = Array.isArray(media) ? media.filter((item) => item?.url) : [];
  const layout = getPostMediaLayout(items.length);
  if (layout === 'none') return null;

  const visible = visibleMediaCount(layout);
  const tiles = items.slice(0, visible);
  const extraCount = Math.max(0, items.length - visible);

  return (
    <div className={`channel-post-media channel-post-media--${layout}`}>
      {tiles.map((item, index) => (
        <PostMediaTile
          key={`${item.type}-${item.url}-${index}`}
          item={item}
          extraCount={index === tiles.length - 1 ? extraCount : 0}
          onEngage={onEngage}
          previewOnly={previewOnly}
        />
      ))}
    </div>
  );
};

export default PostMediaGrid;
