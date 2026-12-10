import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_LIMIT } from '../components/ShowMoreButton/ShowMoreButton';
import Banner from '../components/Banner/Banner';
import VideoBanner from '../components/VideoBanner';
import HomeShorts from '../components/HomeShorts/HomeShorts';
import Categories from '../components/Categories';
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
import { useHomeCategoryRecommendations } from '../hooks/useHomeCategoryRecommendations';
import { isPagedMovieCategory } from '../paged-list/movieCategories';
import './Home.css';

const HOME_MOVIE_SKELETON_COUNT = 3;

const Home = () => {
  const { t } = useTranslation();
  const {
    getMoviesByCategory,
    getSectionById,
    homeContent,
    moviesLoading,
    sections,
  } = useMoviesApi();

  const blocks = Array.isArray(homeContent) ? homeContent : [];
  const showHomeMovieSkeletons = moviesLoading && blocks.length === 0;

  const homeCategoryNames = useMemo(() => {
    const sectionList = Array.isArray(sections) ? sections : [];
    const byId = new Map(sectionList.map((s) => [s.id, s]));
    const names = [];
    for (const block of blocks) {
      if (!block?.sectionId) continue;
      const section = byId.get(block.sectionId);
      if (section?.categoryName && !isPagedMovieCategory(section.categoryName)) names.push(section.categoryName);
    }
    return names;
  }, [blocks, sections]);

  const { byCategory: personalizedByCategory, isLoading: recsLoading } =
    useHomeCategoryRecommendations(homeCategoryNames);

  return (
    <div className="home">
      <Banner />
      <Categories />
      <ForYouMovies />
      <HomeTrailerRows>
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
              return (
                <HomeShorts
                  key={`shorts-${block.variant || idx}`}
                  variant={block.variant}
                />
              );
            }
            if (block.type === 'topRated') {
              return (
                <TopRatedContent
                  key="topRated"
                  limit={DEFAULT_LIMIT}
                  showHorizontalScroll
                  moreTo="/category/topRated"
                />
              );
            }
            if (block.type === 'videoBanner') {
              return <VideoBanner key="videoBanner" typeFilter="movie" />;
            }
            if (block.type === 'recommendedActors') {
              return <RecommendedActors key="recommendedActors" />;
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
              showHorizontalScroll,
            } = section;
            // Guest/login API birinchi; katalog faqat fetch tugagach / bo‘sh / xatoda
            // authReady oldin ham recsLoading=true → skeleton, katalog flash yo‘q
            const isPaged = isPagedMovieCategory(categoryName);
            const personalized = personalizedByCategory[categoryName];
            const hasPersonalized = personalized?.length > 0;
            const waitingRecs = recsLoading && !hasPersonalized;
            const filteredMovies = hasPersonalized
              ? personalized
              : waitingRecs
                ? []
                : isPaged ? [] : getMoviesByCategory(categoryName);
            return (
              <React.Fragment key={sectionType}>
                {isPaged ? (
                  <PagedCategoryRow
                    category={categoryName}
                    sectionType={sectionType}
                    headerTitle={t(titleKey)}
                    moreTo={moreTo || `/category/${encodeURIComponent(categoryName)}`}
                  />
                ) : <Movies
                  sectionType={sectionType}
                  filteredMovies={filteredMovies}
                  limit={DEFAULT_LIMIT}
                  showHorizontalScroll={!!showHorizontalScroll}
                  headerTitle={t(titleKey)}
                  moreTo={moreTo}
                  isLoading={waitingRecs}
                />}
                {sectionType === 'koreaDrama' ? <WeeklyTopMovies /> : null}
                {sectionType === 'animations' ? <MonthlyTopMovies /> : null}
                {sectionType === 'koreaDrama' ? <TrillerSection /> : null}
                {sectionType === 'russianMovies' ? <TopActors /> : null}
                {sectionType === 'actionMovies' ? <WeeklyTopActors /> : null}
              </React.Fragment>
            );
          })}
      </HomeTrailerRows>
    </div>
  );
};

export default Home;
