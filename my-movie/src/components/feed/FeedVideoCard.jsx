import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LikeButton from '../../Music/LikeButton/LikeButton';
import ShareButton from '../ShareButton/ShareButton';
import MovieComments from '../MovieDetail/MovieComments';
import ViewCount from '../ViewCount/ViewCount';
import UploadedAtTime from '../UploadedAtTime/UploadedAtTime';
import { useWishlist } from '../../context/WishlistContext';
import { formatActionCount } from '../../utils/utils';
import './FeedVideoCard.css';

const FeedVideoCard = ({ item }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const commentsRef = useRef(null);
  const [commentsCount, setCommentsCount] = useState(0);
  const wishlistType = item.wishlistType || 'klip';
  const commentType = wishlistType === 'konsert' ? 'konsert' : 'klip';
  const saved = isInWishlist(item.videoId, wishlistType);
  const isShorts = item.type === 'movieShorts' || item.type === 'musicshorts';
  const videoRoute = item.route || `/music/video/${item.videoId}`;

  const channelId = String(item.channelId || '').trim();
  const channelName = item.channelName || '';
  const channelImage = item.channelImage || '';

  const openChannel = (event) => {
    event.stopPropagation();
    if (!channelId) return;
    navigate(`/channel/${encodeURIComponent(channelId)}`);
  };

  return (
    <div className="feed-video-card" onClick={() => navigate(videoRoute)} role="button" tabIndex={0}>
      <div
        className="feed-video-card-profile"
        role="link"
        tabIndex={0}
        onClick={openChannel}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openChannel(event);
          }
        }}
      >
        <img src={channelImage} alt={channelName} className="feed-video-card-avatar" />
        <div className="feed-video-card-profile-text">
          <div className="feed-video-card-name">
            <span className="feed-video-card-name-text">{channelName}</span>
            <img src="/img/galichka.png" alt="" className="feed-artist-name-verified" aria-hidden />
          </div>
          <div className="feed-video-card-type">{t('channel.kind', 'Kanal')}</div>
        </div>
      </div>
      <div className="feed-video-card-media-wrap">
        <img src={item.cover} alt={item.title} className="feed-video-card-cover" />
        <div className="feed-video-card-badge">{item.videoKind}</div>
      </div>
      <div className="feed-video-card-info video-detail-info">
        <span className="video-detail-title">{item.title}</span>
        <span
          className="video-detail-artist-name"
          role="link"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (item.artistId) navigate(`/music/artist/${item.artistId}`);
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && item.artistId) {
              e.preventDefault();
              e.stopPropagation();
              navigate(`/music/artist/${item.artistId}`);
            }
          }}
        >
          {item.artistName}
        </span>
        {!isShorts && item.videoId != null ? (
          <div className="feed-video-card-meta-row">
            <ViewCount
              itemId={item.videoId}
              type={wishlistType === 'konsert' ? 'konsert' : 'klip'}
              variant="text"
              record={false}
              className="view-count-text feed-video-card-view-count"
            />
            <UploadedAtTime
              at={item.createdAt || item.uploadedAt}
              className="feed-video-card-uploaded-at"
            />
          </div>
        ) : null}
      </div>
      <div className="feed-video-card-actions" onClick={(e) => e.stopPropagation()} role="presentation">
        <div className="feed-video-card-actions-like-group">
          {isShorts ? (
            <LikeButton
              variant="shorts"
              contentId={String(item.shortsId || item.videoId)}
              stopPropagation
              className="feed-video-like-button"
            />
          ) : (
            <LikeButton
              contentId={String(item.videoId)}
              persistKey={`video_${item.videoId}`}
              initialLikeCount={item.like}
              initialDislikeCount={item.dislike}
              className="feed-video-like-button"
              likeMeta={{
                category: item.type || wishlistType || 'klip',
                title: item.title || '',
                image: item.cover || '',
                route: videoRoute,
              }}
            />
          )}
          {!isShorts ? (
            <>
              <button
                type="button"
                className="feed-video-comment-button"
                onClick={(e) => {
                  e.stopPropagation();
                  commentsRef.current?.openModal();
                }}
                aria-label="Izohlar"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className="feed-video-comment-count">{formatActionCount(commentsCount)}</span>
              </button>
              <ShareButton
                movie={{ id: item.videoId, title: item.title || '' }}
                contentKind={
                  isShorts
                    ? ''
                    : (wishlistType === 'konsert' || item.type === 'konsert' || item.type === 'concert')
                      ? 'concert'
                      : 'clip'
                }
                sharePath={videoRoute}
                icon="send"
                dropdownInPortal
                className="feed-video-share-wrapper"
                buttonClassName="feed-video-share-button"
              />
            </>
          ) : null}
        </div>
        <button
          type="button"
          className={`feed-video-card-fav ${saved ? 'active' : ''}`}
          aria-label="Saqlash"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(item.videoId, wishlistType);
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
      {!isShorts ? (
        <MovieComments
          ref={commentsRef}
          movieId={`music:${String(item.videoId)}`}
          targetType={commentType}
          modalOnly
          onCountChange={setCommentsCount}
        />
      ) : null}
    </div>
  );
};

export default FeedVideoCard;
