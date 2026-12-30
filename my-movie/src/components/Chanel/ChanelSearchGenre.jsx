import React, { useMemo } from 'react';
import { useMoviesApi } from '../../context/MoviesApiContext';
import { useHomeResourceRequest } from '../../context/HomeResourcesContext';
import { useContentLanguage } from '../../context/ContentLanguageContext';
import { useImageReady } from '../../utils/useImageReady';
import { normalizeImagePath } from '../../utils/utils';
import { channelMovieGenres } from './channelGenre';
import useChannelFilterCatalogs from './useChannelFilterCatalogs';
import HorizontalScroll from '../HorizontalScroll/HorizontalScroll';
import './ChanelSearchGenre.css';

const genreTitle = (genre, lang) => {
  const title = genre?.title;
  if (title && typeof title === 'object') return title[lang] || title.uz || title.ru || '';
  return String(title || '').trim();
};

const GenreCard = ({ genre, title, active, onSelect }) => {
  const imgSrc = normalizeImagePath(genre.img || '');
  const { showSkeleton, imgRef, onLoad, onError, failed } = useImageReady(imgSrc);

  return (
    <button
      type="button"
      className={`chanel-search-genre-card${active ? ' is-active' : ''}${showSkeleton ? ' is-loading' : ''}`}
      aria-pressed={active}
      onClick={() => onSelect(genre)}
    >
      {!failed && imgSrc ? (
        <img
          ref={imgRef}
          src={imgSrc}
          alt=""
          className={showSkeleton ? 'is-loading' : undefined}
          onLoad={onLoad}
          onError={onError}
        />
      ) : null}
      <span>{title}</span>
    </button>
  );
};

const GENRES_RESOURCE = ['genres'];

const ChanelSearchGenre = ({ channelId, selectedId, onSelect }) => {
  const { contentLang } = useContentLanguage();
  useHomeResourceRequest(GENRES_RESOURCE);
  const { allGenres, genresLoading } = useMoviesApi();
  const { movie: channelMovies, loading: catalogLoading } = useChannelFilterCatalogs(channelId);

  const genres = useMemo(
    () => channelMovieGenres(allGenres, channelMovies),
    [allGenres, channelMovies]
  );

  if (!genresLoading && !catalogLoading && genres.length === 0) return null;

  return (
    <div className="chanel-search-genre">
      <p className="chanel-search-genre-title">Janr</p>
      <HorizontalScroll scrollAmount={182}>
        {genres.map((genre) => (
          <GenreCard
            key={genre.id}
            genre={genre}
            title={genreTitle(genre, contentLang)}
            active={selectedId === genre.id}
            onSelect={onSelect}
          />
        ))}
      </HorizontalScroll>
    </div>
  );
};

export default ChanelSearchGenre;
