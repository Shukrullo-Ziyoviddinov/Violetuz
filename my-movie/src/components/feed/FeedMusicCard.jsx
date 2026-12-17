import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import ViewCount from '../ViewCount/ViewCount';
import ShareButton from '../ShareButton/ShareButton';
import { useWishlist } from '../../context/WishlistContext';
import './FeedMusicCard.css';

const activateKey = (e) => e.key === 'Enter' || e.key === ' ';

const formatMusicDuration = (sec) => {
  if (!sec || Number.isNaN(sec)) return '';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')} : ${String(s).padStart(2, '0')}`;
};

const FeedMusicDuration = ({ audioUrl }) => {
  const [duration, setDuration] = useState(null);

  useEffect(() => {
    if (!audioUrl) {
      setDuration(null);
      return undefined;
    }
    const audio = new Audio(audioUrl);
    const onMeta = () => setDuration(audio.duration);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.load();
    return () => {
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.src = '';
    };
  }, [audioUrl]);

  const label = formatMusicDuration(duration);
  if (!label) return null;

  return <div className="feed-music-card-duration">{label}</div>;
};

const FeedMusicCard = ({ item }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const channelId = String(item.channelId || '').trim();
  const channelName = item.channelName || '';
  const channelImage = item.channelImage || '';

  const openChannel = () => {
    if (!channelId) return;
    navigate(`/channel/${encodeURIComponent(channelId)}`);
  };

  const section = item.musicSectionId ? `?section=${encodeURIComponent(item.musicSectionId)}` : '';
  const sharePath =
    item.trackId != null
      ? `/music/${item.trackId}${section}`
      : item.albumId != null
        ? `/music/album/${item.albumId}${section}`
        : '';

  const openMusicDetail = () => {
    if (sharePath) navigate(sharePath);
  };

  const wishlistId = item.trackId != null ? item.trackId : item.albumId;
  const wishlistType = item.trackId != null ? 'music' : 'album';
  const saved = wishlistId != null && isInWishlist(wishlistId, wishlistType);

  return (
    <div className="feed-music-card">
      <div
        className="feed-music-card-profile"
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          openChannel();
        }}
        onKeyDown={(e) => {
          if (activateKey(e)) {
            e.preventDefault();
            openChannel();
          }
        }}
      >
        <img src={channelImage} alt={channelName} className="feed-music-card-avatar" />
        <div className="feed-music-card-profile-text">
          <div className="feed-music-card-name">
            <span className="feed-music-card-name-text">{channelName}</span>
            <img src="/img/galichka.png" alt="" className="feed-artist-name-verified" aria-hidden />
          </div>
          <div className="feed-music-card-type">{t('channel.kind', 'Kanal')}</div>
        </div>
      </div>

      <div
        className="feed-music-card-track"
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          openMusicDetail();
        }}
        onKeyDown={(e) => {
          if (activateKey(e)) {
            e.preventDefault();
            openMusicDetail();
          }
        }}
      >
        <img src={item.cover} alt={item.title} className="feed-music-card-cover" />
        <div className="feed-music-card-track-info">
          <div className="feed-music-card-artist">{item.artistName}</div>
          <div className="feed-music-card-track-name">{item.trackTitle}</div>
          <FeedMusicDuration audioUrl={item.audio} />
        </div>
        <div className="feed-music-card-play">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        </div>
      </div>

      {(item.trackId != null || item.albumId != null) && (
        <div className="feed-music-card-actions">
          <div className="feed-music-card-views-row">
            <ViewCount
              itemId={item.trackId != null ? item.trackId : item.albumId}
              type={item.trackId != null ? 'music' : 'album'}
              variant="icon"
              record={false}
              className="feed-music-card-views"
            />
          </div>
          <ShareButton
            movie={{
              id: item.trackId != null ? item.trackId : item.albumId,
              title: item.trackTitle || item.title || '',
            }}
            contentKind={item.trackId != null ? 'music' : item.albumId != null ? 'album' : ''}
            sharePath={sharePath}
            icon="send"
            dropdownInPortal
            className="feed-music-card-share-wrap"
            buttonClassName="feed-music-card-share-button"
          />
          <button
            type="button"
            className={`feed-music-card-save${saved ? ' active' : ''}`}
            aria-label={saved ? "Sevimlilardan olib tashlash" : 'Saqlash'}
            aria-pressed={saved}
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(wishlistId, wishlistType);
            }}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill={saved ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};

export default FeedMusicCard;
