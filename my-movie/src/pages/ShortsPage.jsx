import React, { useMemo } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { parseRepostShortsParam } from '../components/Repost/repostTypes';
import ShortsVideos from '../components/ShortsVideos/ShortsVideos';
import './ShortsPage.css';

const ShortsPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const startIndex = searchParams.get('startIndex');
  const startIndexNum = startIndex != null ? parseInt(startIndex, 10) : null;
  const shortId = searchParams.get('shortId') || searchParams.get('id');
  const fromFeed = searchParams.get('fromFeed') === '1';
  const artistSeq = searchParams.get('artistSeq');
  const repostIdsRaw = searchParams.get('repostIds');
  const repostIds = useMemo(() => {
    if (!repostIdsRaw || typeof repostIdsRaw !== 'string' || !repostIdsRaw.trim()) return null;
    const parts = repostIdsRaw.split(',').map((s) => s.trim()).filter(Boolean);
    return parts.length ? parts : null;
  }, [repostIdsRaw]);
  const repostShortsRaw = searchParams.get('repostShorts');
  const repostShortsEntries = useMemo(() => parseRepostShortsParam(repostShortsRaw), [repostShortsRaw]);
  const searchShortsRaw = searchParams.get('searchShorts');
  const searchShortsEntries = useMemo(() => parseRepostShortsParam(searchShortsRaw), [searchShortsRaw]);

  const fromHomeLink =
    fromFeed ||
    (startIndex != null && !isNaN(startIndexNum)) ||
    (shortId != null && String(shortId) !== '') ||
    (repostIds != null && repostIds.length > 0) ||
    (repostShortsEntries != null && repostShortsEntries.length > 0);

  const handleCloseFromHome = () => {
    if (!fromHomeLink) return;
    const returnTo = location.state?.shortsReturnTo;
    if (typeof returnTo === 'string' && returnTo) {
      navigate(returnTo, { replace: true });
      return;
    }
    if (fromFeed) {
      navigate('/feed', { replace: true });
      return;
    }
    navigate(-1);
  };

  return (
    <div className="shorts-page">
      <ShortsVideos
        startIndex={isNaN(startIndexNum) ? null : startIndexNum}
        shortId={shortId}
        artistSeq={artistSeq}
        onCloseFromHome={fromHomeLink ? handleCloseFromHome : undefined}
        repostIds={repostIds}
        repostShortsEntries={repostShortsEntries}
        searchShortsEntries={searchShortsEntries}
        shortsType={searchParams.get('shortsType')}
        lockToOpened={fromFeed}
        feedShort={location.state?.initialShort || (fromFeed ? location.state?.feedShort || null : null)}
      />
    </div>
  );
};

export default ShortsPage;
