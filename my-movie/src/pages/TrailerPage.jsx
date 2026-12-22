import React, { useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useMoviesApi } from '../context/MoviesApiContext';
import TrailerModal from '../components/MovieDetail/TrailerModal';
import { useMiniVideoDetailPage } from '../MiniVideo/MiniVideoPlaybackContext';
import '../components/MovieDetail/TrailerModal.css';
import './TrailerPage.css';

const TrailerPage = () => {
  useMiniVideoDetailPage();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { fetchMovieByIdRemote, getMovieByIdLocal } = useMoviesApi();
  const movieId = Number(id);
  const validMovieId = Number.isInteger(movieId) && movieId > 0;
  const movieQuery = useQuery({
    queryKey: ['movie-detail', String(id || '')],
    queryFn: ({ signal }) => fetchMovieByIdRemote(id, signal, { view: 'detail' }),
    enabled: validMovieId,
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => error?.status !== 404 && failureCount < 1,
  });
  const movie = movieQuery.data ?? (validMovieId ? getMovieByIdLocal(id) : null);
  const pageLoading = validMovieId && movieQuery.isPending && !movie;

  const handleClose = () => navigate(-1);

  useEffect(() => {
    document.documentElement.classList.add('trailer-page-lock');
    document.body.classList.add('trailer-page-active');
    return () => {
      document.documentElement.classList.remove('trailer-page-lock');
      document.body.classList.remove('trailer-page-active');
    };
  }, []);

  if (!pageLoading && !movie) {
    return (
      <div className="trailer-page">
        <div className="trailer-page-overlay">
          <div className="trailer-modal">
            <div className="trailer-modal-no-trailers">
              <p>{t('detail.movieNotFound') || 'Movie not found'}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="trailer-page">
      <TrailerModal
        movie={movie}
        initialTrailerId={searchParams.get('trailerId')}
        onClose={handleClose}
        variant="page"
        loading={pageLoading}
      />
    </div>
  );
};

export default TrailerPage;
