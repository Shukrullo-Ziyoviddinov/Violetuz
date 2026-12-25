import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  useHomeMusicCategoryRecommendations,
  musicHomeRecKey,
} from '../hooks/useHomeMusicCategoryRecommendations';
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
  catalogItems,
  onBecameVisible,
  isRecRegistered,
  personalizedByKey,
  loadingByKey,
  isAuthWaiting,
  children,
}) => {
  const sectionRef = useRef(null);
  const visible = useSectionInView(sectionRef, undefined, { once: true });
  useHomeResourceRequest(visible && resourceKey ? [resourceKey] : null);

  const contentType = wishlistTypeToContentType(wishlistType);
  const recKey =
    categoryNameMusic && contentType
      ? musicHomeRecKey(categoryNameMusic, contentType)
      : '';

  useEffect(() => {
    if (visible && categoryNameMusic && contentType) {
      onBecameVisible(categoryNameMusic, contentType);
    }
  }, [visible, categoryNameMusic, contentType, onBecameVisible]);

  const personalized = recKey ? personalizedByKey[recKey] : null;
  const hasPersonalized = personalized?.length > 0;
  const recPending =
    !visible ||
    (Boolean(recKey) &&
      (!isRecRegistered || isAuthWaiting || Boolean(loadingByKey?.[recKey])));

  const items = hasPersonalized
    ? personalized
    : recPending
      ? []
      : catalogItems == null
        ? null
        : catalogItems;
  const waitingRecs = !hasPersonalized && recPending;

  return (
    <div ref={sectionRef}>
      {children({ items, waitingRecs })}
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

  const [visibleRecMap, setVisibleRecMap] = useState({});

  const registerVisibleRec = useCallback((category, contentType) => {
    const key = musicHomeRecKey(category, contentType);
    if (!key) return;
    setVisibleRecMap((prev) => {
      if (prev[key]) return prev;
      return { ...prev, [key]: { category, contentType } };
    });
  }, []);

  const homeRecRequests = useMemo(
    () => Object.values(visibleRecMap),
    [visibleRecMap]
  );

  const {
    byKey: personalizedByKey,
    loadingByKey,
    isAuthWaiting,
  } = useHomeMusicCategoryRecommendations(homeRecRequests);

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
                    const clipRecKey = musicHomeRecKey(
                      clipSection.categoryNameMusic,
                      wishlistTypeToContentType(clipSection.wishlistType || 'klip')
                    );
                    return (
                      <React.Fragment key={clipSection.id}>
                        <LazyMusicHomeBlock
                          resourceKey="clips"
                          categoryNameMusic={clipSection.categoryNameMusic}
                          wishlistType={clipSection.wishlistType || 'klip'}
                          catalogItems={catalog}
                          onBecameVisible={registerVisibleRec}
                          isRecRegistered={Boolean(visibleRecMap[clipRecKey])}
                          personalizedByKey={personalizedByKey}
                          loadingByKey={loadingByKey}
                          isAuthWaiting={isAuthWaiting}
                        >
                          {({ items: data, waitingRecs }) => (
                            <ClipsCards
                              section={{
                                ...clipSection,
                                data: data || [],
                              }}
                              isLoading={waitingRecs}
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
                    const concertRecKey = musicHomeRecKey(
                      concertSection.categoryNameMusic,
                      wishlistTypeToContentType(concertSection.wishlistType || 'konsert')
                    );
                    return (
                      <React.Fragment key={concertSection.id}>
                        <LazyMusicHomeBlock
                          resourceKey="concerts"
                          categoryNameMusic={concertSection.categoryNameMusic}
                          wishlistType={concertSection.wishlistType || 'konsert'}
                          catalogItems={catalog}
                          onBecameVisible={registerVisibleRec}
                          isRecRegistered={Boolean(visibleRecMap[concertRecKey])}
                          personalizedByKey={personalizedByKey}
                          loadingByKey={loadingByKey}
                          isAuthWaiting={isAuthWaiting}
                        >
                          {({ items: data, waitingRecs }) => (
                            <ClipsCards
                              section={{
                                ...concertSection,
                                data: data || [],
                              }}
                              isLoading={waitingRecs}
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
                    const musicRecKey = musicHomeRecKey(
                      section.categoryNameMusic,
                      wishlistTypeToContentType(section.wishlistType || 'music')
                    );
                    return (
                      <React.Fragment key={section.id}>
                        <LazyMusicHomeBlock
                          resourceKey={section.wishlistType === 'album' ? 'albums' : 'music'}
                          categoryNameMusic={section.categoryNameMusic}
                          wishlistType={section.wishlistType || 'music'}
                          catalogItems={null}
                          onBecameVisible={registerVisibleRec}
                          isRecRegistered={Boolean(visibleRecMap[musicRecKey])}
                          personalizedByKey={personalizedByKey}
                          loadingByKey={loadingByKey}
                          isAuthWaiting={isAuthWaiting}
                        >
                          {({ items, waitingRecs }) => (
                            <MusicCards
                              section={section}
                              items={items == null ? undefined : items}
                              isLoading={waitingRecs}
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
