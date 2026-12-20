import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import ScrollTouch from '../ScrollTouch/ScrollTouch';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import { fetchAllStudios } from '../../api/studiosApi';
import { useHomeResources } from '../../context/HomeResourcesContext';
import { queueHomeRequest } from '../../paged-list/homeRequestQueue';
import { getLocalizedText } from '../../utils/utils';
import { toStudioImageSrc } from './movieStudios';
import './MovieStudio.css';

const STUDIO_SKELETON_COUNT = 8;

const MovieStudio = () => {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = i18n.language || 'uz';
  const home = useHomeResources()?.home === true;

  const studiosQuery = useQuery({
    queryKey: ['studios'],
    queryFn: ({ signal }) => home
      ? queueHomeRequest(() => fetchAllStudios({ signal }), { signal, priority: -1 }) : fetchAllStudios({ signal }),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const studios = Array.isArray(studiosQuery.data) ? studiosQuery.data : [];
  const showSkeleton = studiosQuery.isPending && studios.length === 0;
  const showEmpty = !studiosQuery.isPending && studios.length === 0;

  const handleStudioClick = (studioId) => {
    navigate(`/studio/${encodeURIComponent(studioId)}`);
  };

  const isActiveStudio = (studioId) =>
    location.pathname === `/studio/${studioId}`;

  const getStudioLabel = (studio) => {
    const label = getLocalizedText(studio?.title, lang);
    if (label) return label;
    return studio?.id || '';
  };

  return (
    <div className="movie-studio" aria-busy={showSkeleton || undefined}>
      <div className="movie-studio-container">
        <ScrollTouch className="movie-studio-scroll-touch">
          {showSkeleton
            ? Array.from({ length: STUDIO_SKELETON_COUNT }, (_, index) => (
                <span
                  key={`studio-skeleton-${index}`}
                  className="movie-studio-card movie-studio-card--skeleton"
                >
                  <SkeletonLoader
                    variant="movie-studio-card"
                    className="movie-studio-card-skeleton"
                    width="100%"
                    height="100%"
                  />
                </span>
              ))
            : showEmpty
              ? (
                <span className="movie-studio-empty">
                  {studiosQuery.isError
                    ? 'Studiolar yuklanmadi'
                    : 'Studiolar yo‘q'}
                </span>
              )
              : studios.map((studio) => {
                  const label = getStudioLabel(studio);
                  return (
                    <button
                      key={studio.id}
                      type="button"
                      className={`movie-studio-card ${isActiveStudio(studio.id) ? 'movie-studio-card--active' : ''}`}
                      onClick={() => handleStudioClick(studio.id)}
                      aria-label={label}
                      title={label}
                    >
                      <img
                        src={toStudioImageSrc(studio.img)}
                        alt={label}
                        className="movie-studio-card-img"
                        draggable={false}
                        loading="lazy"
                      />
                    </button>
                  );
                })}
        </ScrollTouch>
      </div>
    </div>
  );
};

export default MovieStudio;
