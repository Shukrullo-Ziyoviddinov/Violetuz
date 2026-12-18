import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWishlist } from '../../context/WishlistContext';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import MovieSoundtrackRow from './MovieSoundtrackRow';
import './MovieSoundtracks.css';

const trackTitle = (track) => {
  const title = track?.title;
  if (title == null) return '';
  if (typeof title === 'object') return title.uz || title.ru || title.en || '';
  return String(title);
};

const SoundtrackCard = ({ track, artistName, onOpen, nodeRef }) => {
  const { toggleWishlist, isInWishlist } = useWishlist();
  const imgSrc = typeof track.img === 'string' ? track.img : '';
  const { imgRef, onLoad, onError, failed } = useImageReady(imgSrc);
  const saved = isInWishlist(track.id, 'music');

  const open = () => onOpen(track.id);

  const onSave = (event) => {
    event.stopPropagation();
    toggleWishlist(track.id, 'music');
  };

  return (
    <div ref={nodeRef} className="movie-soundtrack-card" onClick={open} role="link" tabIndex={0} onKeyDown={(event) => {
      if (event.key === 'Enter') open();
    }}>
      <div className="movie-soundtrack-cover">
        {!failed && imgSrc ? (
          <img ref={imgRef} src={imgSrc} alt="" onLoad={onLoad} onError={onError} />
        ) : null}
        <button
          type="button"
          className={`movie-soundtrack-save${saved ? ' is-saved' : ''}`}
          onClick={onSave}
          aria-label="Saqlash"
          aria-pressed={saved}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
        <span className="movie-soundtrack-play" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21" />
          </svg>
        </span>
        <div className="movie-soundtrack-info">
          <div className="movie-soundtrack-title">{trackTitle(track)}</div>
          {artistName ? <div className="movie-soundtrack-artist">{artistName}</div> : null}
        </div>
      </div>
    </div>
  );
};

/**
 * Kino saundtreklari. movieSauntrik dagi id larni musiqa katalogidan o‘qiydi.
 * Tartib massiv tartibi. Algoritm yo‘q.
 */
const SoundtrackCardSkeleton = ({ nodeRef }) => (
  <div ref={nodeRef} className="movie-soundtrack-card movie-soundtrack-card--skeleton" aria-hidden="true">
    <div className="movie-soundtrack-cover">
      <SkeletonLoader variant="movie-soundtrack-cover" />
      <span className="movie-soundtrack-save movie-soundtrack-save--skeleton">
        <SkeletonLoader variant="movie-soundtrack-save" />
      </span>
      <span className="movie-soundtrack-play movie-soundtrack-play--skeleton">
        <SkeletonLoader variant="movie-soundtrack-play" />
      </span>
      <div className="movie-soundtrack-info">
        <SkeletonLoader variant="movie-soundtrack-title" />
        <SkeletonLoader variant="movie-soundtrack-artist" />
      </div>
    </div>
  </div>
);

export default function MovieSoundtracks({ movie, title, pending = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const heading = title || t('detail.movieSoundtracks', 'Saundtrek');
  const openTrack = (id) => navigate(`/music/${id}`);
  return (
    <MovieSoundtrackRow movie={movie} kind="music" pending={pending} heading={heading}
      className="movie-soundtracks" titleVariant="movie-soundtrack-section-title"
      CardSkeleton={SoundtrackCardSkeleton}
      renderCard={(track, nodeRef) => (
        <SoundtrackCard key={track.id} track={track} artistName={track.artistName} onOpen={openTrack} nodeRef={nodeRef} />
      )}
    />
  );
}
