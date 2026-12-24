import React from 'react';
import { toStudioImageSrc } from './movieStudios';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import './MovieStudioBanner.css';

const MovieStudioBanner = ({ studio, isLoading = false }) => {
  const src = toStudioImageSrc(studio?.banner);
  const { showSkeleton: imgSkeleton, imgRef, onLoad, onError, failed } = useImageReady(src);
  const showSkeleton = Boolean(isLoading) || (Boolean(src) && imgSkeleton);

  if (!isLoading && !src) return null;
  if (!isLoading && failed) return null;

  const label =
    (typeof studio?.title === 'string' ? studio.title : studio?.title?.uz) ||
    studio?.id ||
    '';

  return (
    <div
      className={`movie-studio-banner${showSkeleton ? ' movie-studio-banner--loading' : ''}`}
      aria-busy={showSkeleton || undefined}
    >
      {showSkeleton && (
        <SkeletonLoader
          variant="block"
          className="movie-studio-banner-skeleton"
        />
      )}
      {src ? (
        <img
          ref={imgRef}
          src={src}
          alt={label}
          className={`movie-studio-banner-img${
            showSkeleton ? ' movie-studio-banner-img--loading' : ''
          }`}
          draggable={false}
          onLoad={onLoad}
          onError={onError}
        />
      ) : null}
    </div>
  );
};

export default MovieStudioBanner;
