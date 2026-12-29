import React from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_LIMIT } from '../components/ShowMoreButton/ShowMoreButton';
import Banner from '../components/Banner/Banner';
import VideoBanner from '../components/VideoBanner';
import HomeShorts from '../components/HomeShorts/HomeShorts';
import Categories from '../components/Categories';
import MovieStudio from '../components/MovieStudio';
import Movies from '../components/Movies/Movies';
import PagedCategoryRow from '../components/Movies/PagedCategoryRow';
import TopRatedContent from '../components/TopRatedContent/TopRatedContent';
import RecommendedActors from '../components/RecommendedActors/RecommendedActors';
import TopActors from '../components/TopActors/TopActors';
import WeeklyTopActors from '../components/WeeklyTopActors/WeeklyTopActors';
import WeeklyTopMovies from '../components/WeeklyTopMovies/WeeklyTopMovies';
import MonthlyTopMovies from '../components/MonthlyTopMovies/MonthlyTopMovies';
import TrillerSection from '../components/Triller/TrillerSection';
import ForYouMovies from '../components/ForYouMovies/ForYouMovies';
import HomeTrailerRows from '../trailer-home-feed/HomeTrailerRows';
import { useMoviesApi } from '../context/MoviesApiContext';
import DeferredHomeBlock, { HOME_BLOCK_RESOURCES } from './DeferredHomeBlock';
import './Home.css';

const HOME_MOVIE_SKELETON_COUNT = 3;

const Home = () => {
  const { t } = useTranslation();
  const {
    getSectionById,
    homeContent,
    moviesLoading,
  } = useMoviesApi();

  const blocks = Array.isArray(homeContent) ? homeContent : [];
  const showHomeMovieSkeletons = moviesLoading && blocks.length === 0;

  return (
    <div className="home">
      <Categories />
      <Banner />
      <MovieStudio />
      <ForYouMovies />
      <HomeTrailerRows deferSpread={showHomeMovieSkeletons}>
      {showHomeMovieSkeletons
        ? Array.from({ length: HOME_MOVIE_SKELETON_COUNT }, (_, index) => (
            <Movies
              key={`home-movies-skeleton-${index}`}
              sectionType="recommended"
              filteredMovies={[]}
              limit={DEFAULT_LIMIT}
              showHorizontalScroll
              isLoading
            />
          ))
        : blocks.map((block, idx) => {
            if (block.type === 'shorts') {
              if (idx === 0) {
                return (
                  <HomeShorts
                    key={`shorts-${block.variant || idx}`}
                    variant={block.variant}
                  />
                );
              }
              return (
                <DeferredHomeBlock key={`shorts-${block.variant || idx}`}>
                  <HomeShorts variant={block.variant} />
                </DeferredHomeBlock>
              );
            }
            if (block.type === 'topRated') {
              return <TopRatedContent key="topRated" />;
            }
            if (block.type === 'videoBanner') {
              return <DeferredHomeBlock key="videoBanner" resources={HOME_BLOCK_RESOURCES.videoBanner}><VideoBanner typeFilter="movie" /></DeferredHomeBlock>;
            }
            if (block.type === 'recommendedActors') {
              return <DeferredHomeBlock key="recommendedActors"><RecommendedActors /></DeferredHomeBlock>;
            }
            const section = getSectionById(block.sectionId);
            if (!section) {
              if (moviesLoading) {
                return (
                  <Movies
                    key={`section-skeleton-${block.sectionId || idx}`}
                    sectionType={block.sectionId || 'recommended'}
                    filteredMovies={[]}
                    limit={DEFAULT_LIMIT}
                    showHorizontalScroll
                    isLoading
                  />
                );
              }
              return null;
            }
            const {
              id: sectionType,
              categoryName,
              titleKey,
              moreTo,
            } = section;
            return (
              <React.Fragment key={sectionType}>
                <PagedCategoryRow
                  category={categoryName}
                  sectionType={sectionType}
                  headerTitle={t(titleKey)}
                  moreTo={moreTo || `/category/${encodeURIComponent(categoryName)}`}
                />
                {sectionType === 'koreaDrama' ? <DeferredHomeBlock><WeeklyTopMovies /></DeferredHomeBlock> : null}
                {sectionType === 'animations' ? <DeferredHomeBlock><MonthlyTopMovies /></DeferredHomeBlock> : null}
                {sectionType === 'koreaDrama' ? <TrillerSection /> : null}
                {sectionType === 'russianMovies' ? <DeferredHomeBlock><TopActors /></DeferredHomeBlock> : null}
                {sectionType === 'actionMovies' ? <DeferredHomeBlock><WeeklyTopActors /></DeferredHomeBlock> : null}
              </React.Fragment>
            );
          })}
      </HomeTrailerRows>
    </div>
  );
};

export default Home;
