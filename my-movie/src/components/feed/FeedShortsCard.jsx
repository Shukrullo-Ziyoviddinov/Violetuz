import React, { useCallback, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LikeButton from '../../Music/LikeButton/LikeButton';
import ViewCount from '../ViewCount/ViewCount';
import ShortsComments from '../ShortsVideos/ShortsComments';
import ShortsVideoThumb from '../ShortsVideos/ShortsVideoThumb';
import { useWishlist } from '../../context/WishlistContext';
import { formatActionCount } from '../../utils/utils';
import { shortsWishlistType } from '../../store/slices/wishlistUtils';
import { useFeedShortsActive } from './FeedShortsPlayback';
import './FeedShortsCard.css';

const FeedShortsCard = ({ item }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const commentsRef = useRef(null);
  const [commentsCount, setCommentsCount] = useState(0);

  const shortsId = item.shortsId ?? item.videoId ?? item.catalogId;
  const playbackKey = `${item.type}:${shortsId}`;
  const { isActive, report, muted, setMuted } = useFeedShortsActive(playbackKey);
  const reportRef = useRef(report);
  reportRef.current = report;
  const onIntersectRatio = useCallback(
    (ratio) => reportRef.current(playbackKey, ratio),
    [playbackKey]
  );
  const isMusic = item.type === 'musicshorts';
  const wishlistType = item.wishlistType || shortsWishlistType(item);
  const saved = isInWishlist(shortsId, wishlistType);
  const videoSrc = item.videoUrl || '';
  const route = item.route || `/shorts?shortId=${shortsId}&shortsType=${item.type}&fromFeed=1`;

  const channelId = String(item.channelId || '').trim();
  const actorId = item.actorId;
  const artistId = item.artistId;
  const ownerType = item.ownerType || (channelId ? 'channel' : actorId ? 'actor' : 'artist');
  const ownerName =
    (ownerType === 'channel' && item.channelName) ||
    item.actorName ||
    item.artistName ||
    item.channelName ||
    '';
  const ownerImage =
    (ownerType === 'channel' && item.channelImage) ||
    item.actorImage ||
    item.artistImage ||
    item.channelImage ||
    '';
  const ownerKind =
    ownerType === 'channel'
      ? t('channel.kind', 'Kanal')
      : ownerType === 'actor'
        ? t('feed.ownerActor', 'Aktyor')
        : t('feed.ownerArtist', 'Artist');

  const openOwner = (event) => {
    event.stopPropagation();
    if (ownerType === 'channel' && channelId) {
      navigate(`/channel/${encodeURIComponent(channelId)}`);
      return;
    }
    if (ownerType === 'actor' && actorId) {
      navigate(`/actor/${actorId}`);
      return;
    }
    if (artistId) {
      navigate(`/music/artist/${artistId}`);
    }
  };

  const openShort = () => {
    navigate(route, {
      state: {
        shortsReturnTo: `${location.pathname}${location.search}`,
        feedShort: {
          id: shortsId,
          type: item.type,
          video: { uz: videoSrc, ru: videoSrc },
          videoUrl: videoSrc,
        },
      },
    });
  };

  return (
    <div
      className="feed-shorts-card"
      onClick={openShort}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openShort();
        }
      }}
    >
      <div
        className="feed-shorts-card-profile"
        role="link"
        tabIndex={0}
        onClick={openOwner}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openOwner(event);
          }
        }}
      >
        {ownerImage ? (
          <img src={ownerImage} alt={ownerName} className="feed-shorts-card-avatar" />
        ) : (
          <span className="feed-shorts-card-avatar" aria-hidden="true" />
        )}
        <div className="feed-shorts-card-profile-text">
          <div className="feed-shorts-card-name">
            <span className="feed-shorts-card-name-text">{ownerName}</span>
            <img
              src={channelId ? '/img/galichka2.png' : '/img/galichka.png'}
              alt=""
              className="feed-shorts-card-verified"
              aria-hidden
            />
          </div>
          <div className="feed-shorts-card-type">{ownerKind}</div>
        </div>
      </div>

      <div className="feed-shorts-card-media">
        <ShortsVideoThumb
          videoSrc={videoSrc}
          playWhenVisible
          playbackActive={isActive}
          onIntersectRatio={onIntersectRatio}
          deferMedia
          muted={muted}
          className="shorts-video-thumb feed-shorts-card-thumb"
        />
        <button
          type="button"
          className="feed-shorts-mute"
          onClick={(event) => {
            event.stopPropagation();
            setMuted((value) => !value);
          }}
          onMouseDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
        >
          {muted ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="16" y1="9" x2="22" y2="15" />
              <line x1="22" y1="9" x2="16" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
          )}
        </button>
      </div>

      {item.title ? <h3 className="feed-shorts-card-title">{item.title}</h3> : null}

      <div className="feed-shorts-card-actions" onClick={(event) => event.stopPropagation()} role="presentation">
        <div className="feed-shorts-card-actions-main">
          <LikeButton
            variant="shorts"
            contentId={String(shortsId)}
            stopPropagation
            className="feed-shorts-like"
          />
          <button
            type="button"
            className="feed-shorts-comment-btn"
            onClick={(event) => {
              event.stopPropagation();
              commentsRef.current?.openShortsModal?.();
            }}
            aria-label="Izohlar"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            {commentsCount > 0 ? (
              <span className="feed-shorts-comment-count">{formatActionCount(commentsCount)}</span>
            ) : null}
          </button>
          <ViewCount
            itemId={shortsId}
            type={isMusic ? 'musicshorts' : 'movieShorts'}
            variant="icon"
            record={false}
            className="feed-shorts-views"
          />
        </div>
        <button
          type="button"
          className={`feed-shorts-card-fav${saved ? ' is-active' : ''}`}
          aria-label="Saqlash"
          onClick={(event) => {
            event.stopPropagation();
            toggleWishlist(shortsId, wishlistType);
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

      <ShortsComments
        ref={commentsRef}
        shortsId={shortsId}
        targetType={isMusic ? 'musicShorts' : 'shorts'}
        compact
        onCountChange={setCommentsCount}
      />
    </div>
  );
};

export default FeedShortsCard;
