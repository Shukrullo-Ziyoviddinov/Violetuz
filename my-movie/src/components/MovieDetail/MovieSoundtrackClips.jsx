import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWishlist } from '../../context/WishlistContext';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { useImageReady } from '../../utils/useImageReady';
import MovieSoundtrackRow from './MovieSoundtrackRow';
import './MovieSoundtrackClips.css';

const clipTitle = (clip) => {
  const title = clip?.title;
  if (title == null) return '';
  if (typeof title === 'object') return title.uz || title.ru || title.en || '';
  return String(title);
};

const videoKind = (item) => {
  const type = String(item?.type || '').toLowerCase();
  return type === 'konsert' || type === 'concert' ? 'konsert' : 'klip';
};

const SoundtrackClipCard = ({ clip, artistName, onOpen, nodeRef }) => {
  const { toggleWishlist, isInWishlist } = useWishlist();
  const imgSrc = typeof clip.img === 'string' ? clip.img : '';
  const { imgRef, onLoad, onError, failed } = useImageReady(imgSrc);
  const kind = videoKind(clip);
  const saved = isInWishlist(clip.id, kind);

  const open = () => onOpen(clip.id);

  const onSave = (event) => {
    event.stopPropagation();
    toggleWishlist(clip.id, kind);
  };

  return (
    <div
      ref={nodeRef}
      className="movie-soundtrack-clip-card"
      onClick={open}
      role="link"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter') open();
      }}
    >
      <div className="movie-soundtrack-clip-cover">
        {!failed && imgSrc ? (
          <img ref={imgRef} src={imgSrc} alt="" onLoad={onLoad} onError={onError} />
        ) : null}
        <button
          type="button"
          className={`movie-soundtrack-clip-save${saved ? ' is-saved' : ''}`}
          onClick={onSave}
          aria-label="Saqlash"
          aria-pressed={saved}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
        <span className="movie-soundtrack-clip-play" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21" />
          </svg>
        </span>
        <div className="movie-soundtrack-clip-info">
          <div className="movie-soundtrack-clip-title">{clipTitle(clip)}</div>
          {artistName ? <div className="movie-soundtrack-clip-artist">{artistName}</div> : null}
        </div>
      </div>
    </div>
  );
};

/**
 * Kino videolari. movieSauntrikVideo dagi id ni klip yoki konsert katalogidan o‘qiydi.
 * Id ikkalasida ham bo‘lsa tushib qoladi. Tartib massiv tartibi. Algoritm yo‘q.
 */
const SoundtrackClipCardSkeleton = ({ nodeRef }) => (
  <div ref={nodeRef} className="movie-soundtrack-clip-card movie-soundtrack-clip-card--skeleton" aria-hidden="true">
    <div className="movie-soundtrack-clip-cover">
      <SkeletonLoader variant="movie-soundtrack-clip-cover" />
      <span className="movie-soundtrack-clip-save movie-soundtrack-clip-save--skeleton">
        <SkeletonLoader variant="movie-soundtrack-clip-save" />
      </span>
      <span className="movie-soundtrack-clip-play movie-soundtrack-clip-play--skeleton">
        <SkeletonLoader variant="movie-soundtrack-clip-play" />
      </span>
      <div className="movie-soundtrack-clip-info">
        <SkeletonLoader variant="movie-soundtrack-clip-title" />
        <SkeletonLoader variant="movie-soundtrack-clip-artist" />
      </div>
    </div>
  </div>
);

export default function MovieSoundtrackClips({ movie, title, pending = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const heading = title || t('detail.movieSoundtrackClips', 'Saundtrek videolar');
  const openClip = (id) => navigate(`/music/video/${id}`);
  return (
    <MovieSoundtrackRow movie={movie} kind="video" pending={pending} heading={heading}
      className="movie-soundtrack-clips" titleVariant="movie-soundtrack-clips-title"
      CardSkeleton={SoundtrackClipCardSkeleton}
      renderCard={(clip, nodeRef) => (
        <SoundtrackClipCard key={clip.id} clip={clip} artistName={clip.artistName} onOpen={openClip} nodeRef={nodeRef} />
      )}
    />
  );
}
