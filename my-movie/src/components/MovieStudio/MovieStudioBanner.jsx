import React from 'react';
import { toStudioImageSrc } from './movieStudios';
import './MovieStudioBanner.css';

const MovieStudioBanner = ({ studio }) => {
  const src = toStudioImageSrc(studio?.banner);
  if (!src) return null;

  const label =
    (typeof studio?.title === 'string' ? studio.title : studio?.title?.uz) ||
    studio?.id ||
    '';

  return (
    <div className="movie-studio-banner">
      <img
        src={src}
        alt={label}
        className="movie-studio-banner-img"
        draggable={false}
      />
    </div>
  );
};

export default MovieStudioBanner;
