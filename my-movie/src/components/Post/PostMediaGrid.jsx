import React, { useCallback, useRef, useState } from 'react';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useSectionInView } from '../../paged-list/useSectionInView';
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

const videoFrameSrc = (url) => {
  const raw = String(url || '').trim();
  if (!raw || raw.includes('#')) return raw;
  return `${raw}#t=0.1`;
};

const PostMediaTile = ({ item, extraCount = 0, previewOnly = false, onOpen, mediaKey }) => {
  const tileRef = useRef(null);
  const isVideo = item?.type === 'video';
  const useVideoEl = isVideo && !item?.thumbnail;
  const inView = useSectionInView(tileRef);
  const preview = isVideo ? item.thumbnail || item.url : item.url;
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const imgRef = useCallback((el) => {
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    }
  }, []);
  const showExtra = extraCount > 0;
  const showSkeleton = useVideoEl
    ? !videoReady && !videoFailed
    : Boolean(preview) && !imgLoaded && !imgFailed;

  const inner = (
    <>
      {showSkeleton ? (
        <SkeletonLoader
          variant="block"
          className="channel-post-tile-skeleton"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        />
      ) : null}
      {preview ? (
        useVideoEl ? (
          videoFailed ? (
            <MediaFallback />
          ) : (
            <video
              src={inView ? videoFrameSrc(item.url) : undefined}
              muted
              playsInline
              preload={inView ? 'metadata' : 'none'}
              onLoadedData={(event) => {
                event.currentTarget.pause();
                setVideoReady(true);
              }}
              onError={() => setVideoFailed(true)}
            />
          )
        ) : imgFailed ? (
          <MediaFallback />
        ) : (
          <img
            ref={imgRef}
            src={preview}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
          />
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
        ref={useVideoEl ? tileRef : undefined}
        className={`channel-post-tile${isVideo ? ' is-video' : ' is-image'}`}
        data-post-media={mediaKey || undefined}
      >
        {inner}
      </div>
    );
  }

  return (
    <button
      ref={useVideoEl ? tileRef : undefined}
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
