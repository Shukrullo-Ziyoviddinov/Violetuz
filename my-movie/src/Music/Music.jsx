import React, { useCallback, useMemo, useRef } from 'react';
import MusicBanner from './MusicBanner/MusicBanner';
import VideoBanner from '../components/VideoBanner';
import MusicCards from './MusicCards/MusicCards';
import ClipsCards from './ClipsCards/ClipsCards';
import HomeShorts from '../components/HomeShorts/HomeShorts';
import RecommendedArtists from './RecommendedArtists/RecommendedArtists';
import TopArtist from './TopArtist/TopArtist';
import WeeklyTopArtist from './WeeklyTopArtist/WeeklyTopArtist';
import WeeklyTopMusic from './WeeklyTopMusic/WeeklyTopMusic';
import MonthlyTopMusic from './MonthlyTopMusic/MonthlyTopMusic';
import PopularAlbums from './PopularAlbums/PopularAlbums';
import PopularArtists from './PopularArtists/PopularArtists';
import PopularClips from './PopularClips/PopularClips';
import ForYouMusic from './ForYouMusic/ForYouMusic';
import YourMixes from './YourMixes/YourMixes';
import { ActiveClipProvider } from '../components/cartochkaHoverModal/ActiveClipContext';
import { useMusicApi } from '../context/MusicApiContext';
import { useHomeResourceRequest } from '../context/HomeResourcesContext';
import { useSectionInView } from '../paged-list/useSectionInView';
import { useVisibleCount } from '../paged-list/useVisibleCount';
import { usePagedMusicCategory } from '../hooks/usePagedMusicSections';
import { wishlistTypeToContentType } from '../api/musicRecommendationsApi';
import './Music.css';

const MUSIC_SECTION_SKELETON_COUNT = 3;
const MUSIC_SKELETON_SECTION = {
  id: 'music-skeleton',
  titleKey: '',
  titleDefault: '',
  wishlistType: 'music',
  initialCount: 10,
};

const LazyMusicVideoBanner = ({ typeFilter = 'music' }) => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible ? ['videoBanners'] : null);

  return (
    <div ref={sectionRef}>
      <VideoBanner typeFilter={typeFilter} awaitingResource={!visible} />
    </div>
  );
};

const LazyMusicHomeBlock = ({
  resourceKey,
  categoryNameMusic,
  wishlistType,
  initialCount = 10,
  catalogItems,
  children,
}) => {
  const sectionRef = useRef(null);
  const containerRef = useRef(null);
  const firstCardRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible && resourceKey ? [resourceKey] : null);
  const {
    allMusic,
    allAlbums,
    allClips,
    allConcerts,
    musicLoading,
    albumsLoading,
    clipsLoading,
    concertsLoading,
  } = useMusicApi();

  const contentType = wishlistTypeToContentType(wishlistType);
  const maxItems = Number(initialCount) > 0 ? Number(initialCount) : 10;
  const visibleCount = useVisibleCount(containerRef, firstCardRef);
  const visibleRef = useRef(0);
  visibleRef.current = visibleCount;
  const getLimit = useCallback(() => Math.min(visibleRef.current, maxItems), [maxItems]);

  const {
    items: pagedRows,
    hasMore,
    remainingSlots,
    hasLoaded,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
  } = usePagedMusicCategory({
    category: categoryNameMusic,
    contentType,
    enabled: Boolean(visible && categoryNameMusic && contentType),
    maxItems,
    totalLimit: 120,
    getLimit,
  });

  const catalogById = useMemo(() => {
    const source =
      contentType === 'album'
        ? allAlbums
        : contentType === 'clip'
        ? allClips
        : contentType === 'concert'
        ? allConcerts
        : allMusic;
    return new Map((source || []).map((item) => [String(item.id), item]));
  }, [allAlbums, allClips, allConcerts, allMusic, contentType]);

  const catalogStillLoading =
    contentType === 'album'
      ? albumsLoading
      : contentType === 'clip'
      ? clipsLoading
      : contentType === 'concert'
      ? concertsLoading
      : musicLoading;

  const joinedItems = useMemo(() => {
    if (!pagedRows.length) return [];
    const out = [];
    for (const row of pagedRows) {
      const found = catalogById.get(String(row.contentId ?? row.id ?? ''));
      if (found) out.push(found);
    }
    return out;
  }, [catalogById, pagedRows]);

  const onLoadMore = useCallback(
    (limit) => {
      const step = Math.min(
        Math.max(1, Number(limit) || visibleRef.current || 8),
        Math.max(0, maxItems - pagedRows.length)
      );
      if (step > 0) fetchNextPage(step);
    },
    [fetchNextPage, maxItems, pagedRows.length]
  );

  const hasRecConfig = Boolean(categoryNameMusic && contentType);
  const recPending =
    !visible ||
    (hasRecConfig && ((!hasLoaded && isLoading) || (pagedRows.length > 0 && catalogStillLoading && joinedItems.length === 0)));
  const useFallback = hasRecConfig && hasLoaded && !hasMore && pagedRows.length === 0;

  const items = recPending
    ? []
    : useFallback || !hasRecConfig
    ? (catalogItems == null ? null : catalogItems)
    : joinedItems;

  const serverPaging =
    hasRecConfig && !useFallback
      ? {
          containerRef,
          firstCardRef,
          visibleCount,
          remainingSlots,
          hasMore,
          isFetchingNextPage,
          onLoadMore,
        }
      : null;

  return (
    <div ref={sectionRef}>
      {children({ items, waitingRecs: recPending, serverPaging })}
    </div>
  );
};

const Music = () => {
  const {
    getSectionById,
    getClipSectionById,
    getConcertSectionById,
    getClipsByCategory,
    getConcertsByCategory,
    pageContent,
    pageContentLoading,
    sectionsLoading,
    clipSectionsLoading,
    concertSectionsLoading,
  } = useMusicApi();

  const blocks = Array.isArray(pageContent) ? pageContent : [];
  const showMusicSectionSkeletons = pageContentLoading && blocks.length === 0;

  return (
    <ActiveClipProvider>
      <div className="music-section">
        <MusicBanner />
        <div className="music-container">
          <YourMixes />
          <ForYouMusic />
          {showMusicSectionSkeletons
            ? Array.from({ length: MUSIC_SECTION_SKELETON_COUNT }, (_, index) => (
                <MusicCards
                  key={`music-section-skeleton-${index}`}
                  section={{ ...MUSIC_SKELETON_SECTION, id: `music-skeleton-${index}` }}
                  isLoading
                />
              ))
            : blocks.map((block, idx) => {
                if (block.type === 'shorts') {
                  return (
                    <HomeShorts
                      key={`shorts-${block.variant || idx}`}
                      source={block.source || 'music'}
                      variant={block.variant}
                    />
                  );
                }

                if (block.type === 'videoBanner') {
                  return (
                    <LazyMusicVideoBanner
                      key={`video-banner-${idx}`}
                      typeFilter={block.typeFilter || 'music'}
                    />
                  );
                }

                if (block.type === 'recommendedArtists') {
                  return <RecommendedArtists key="recommended-artists" />;
                }

                if (block.type === 'clips') {
                  const clipSection = getClipSectionById(block.sectionId);
                  if (clipSection) {
                    const catalog = getClipsByCategory(clipSection.categoryNameMusic);
                    return (
                      <React.Fragment key={clipSection.id}>
                        <LazyMusicHomeBlock
                          resourceKey="clips"
                          categoryNameMusic={clipSection.categoryNameMusic}
                          wishlistType={clipSection.wishlistType || 'klip'}
                          initialCount={clipSection.initialCount}
                          catalogItems={catalog}
                        >
                          {({ items: data, waitingRecs, serverPaging }) => (
                            <ClipsCards
                              section={{
                                ...clipSection,
                                data: data || [],
                              }}
                              isLoading={waitingRecs}
                              serverPaging={serverPaging}
                            />
                          )}
                        </LazyMusicHomeBlock>
                        {clipSection.id === 'trend-clips' ? (
                          <>
                            <PopularArtists />
                            <WeeklyTopMusic />
                          </>
                        ) : null}
                        {clipSection.id === 'visual-beats' ? <PopularAlbums /> : null}
                        {clipSection.id === 'sevgi-va-ichq' ? (
                          <WeeklyTopArtist />
                        ) : null}
                      </React.Fragment>
                    );
                  }

                  const concertSection = getConcertSectionById(block.sectionId);
                  if (concertSection) {
                    const catalog = getConcertsByCategory(
                      concertSection.categoryNameMusic
                    );
                    return (
                      <React.Fragment key={concertSection.id}>
                        <LazyMusicHomeBlock
                          resourceKey="concerts"
                          categoryNameMusic={concertSection.categoryNameMusic}
                          wishlistType={concertSection.wishlistType || 'konsert'}
                          initialCount={concertSection.initialCount}
                          catalogItems={catalog}
                        >
                          {({ items: data, waitingRecs, serverPaging }) => (
                            <ClipsCards
                              section={{
                                ...concertSection,
                                data: data || [],
                              }}
                              isLoading={waitingRecs}
                              serverPaging={serverPaging}
                            />
                          )}
                        </LazyMusicHomeBlock>
                        {concertSection.id === 'jaxon-concerts' ? (
                          <MonthlyTopMusic />
                        ) : null}
                      </React.Fragment>
                    );
                  }

                  if (clipSectionsLoading || concertSectionsLoading || pageContentLoading) {
                    return (
                      <ClipsCards
                        key={`clips-skeleton-${block.sectionId || idx}`}
                        section={{
                          id: `clips-skeleton-${block.sectionId || idx}`,
                          titleKey: '',
                          titleDefault: '',
                          wishlistType: 'klip',
                          initialCount: 10,
                          data: [],
                        }}
                        isLoading
                      />
                    );
                  }

                  return null;
                }

                if (block.type === 'music') {
                  const section = getSectionById(block.sectionId);
                  if (section) {
                    return (
                      <React.Fragment key={section.id}>
                        <LazyMusicHomeBlock
                          resourceKey={section.wishlistType === 'album' ? 'albums' : 'music'}
                          categoryNameMusic={section.categoryNameMusic}
                          wishlistType={section.wishlistType || 'music'}
                          initialCount={section.initialCount}
                          catalogItems={null}
                        >
                          {({ items, waitingRecs, serverPaging }) => (
                            <MusicCards
                              section={section}
                              items={items == null ? undefined : items}
                              isLoading={waitingRecs}
                              serverPaging={serverPaging}
                            />
                          )}
                        </LazyMusicHomeBlock>
                        {section.id === 'music-drops' ? <TopArtist /> : null}
                        {section.id === 'music-library' ? <PopularClips /> : null}
                      </React.Fragment>
                    );
                  }

                  if (sectionsLoading || pageContentLoading) {
                    return (
                      <MusicCards
                        key={`section-skeleton-${block.sectionId || idx}`}
                        section={{
                          ...MUSIC_SKELETON_SECTION,
                          id: `section-skeleton-${block.sectionId || idx}`,
                        }}
                        isLoading
                      />
                    );
                  }

                  return null;
                }

                return null;
              })}
        </div>
      </div>
    </ActiveClipProvider>
  );
};

export default Music;
