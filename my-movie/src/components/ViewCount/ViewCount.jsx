import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import {
  fetchViewCountBatched,
  readCachedViewCount,
  recordViewRequest,
} from '../../api/viewsApi';
import { formatActionCount } from '../../utils/utils';
import SkeletonLoader from '../SkeletonLoader/SkeletonLoader';
import './ViewCount.css';

/**
 * Umumiy ko‘rishlar komponenti (movie / music / klip / konsert / triller / trailer).
 *
 * variant:
 * - "icon"  — ko‘z + son (movie detail)
 * - "text"  — "1K marta ko'rishlar" (video detail / trailer)
 *
 * record:
 * - true  (default) — login user uchun ko‘rishni yozadi (+1, bir marta)
 * - false — faqat sonni ko‘rsatadi, hisoblamaydi
 *
 * iconKind (faqat variant="icon"):
 * - "eye" (default)
 * - "headphones" — musiqa kartochkalari
 */
const ViewCount = ({
  itemId,
  type,
  variant = 'icon',
  className,
  countFormatter = formatActionCount,
  record = true,
  iconKind = 'eye',
}) => {
  const { t } = useTranslation();
  const { isLoggedIn } = useAuth();
  const shouldRecord = Boolean(record && isLoggedIn);
  const initialCached = !shouldRecord
    ? readCachedViewCount({ id: itemId, type })
    : null;
  const [viewCount, setViewCount] = useState(() => initialCached ?? 0);
  const [loading, setLoading] = useState(() => initialCached === null);

  useEffect(() => {
    if (itemId == null || itemId === '' || !type) return undefined;

    let cancelled = false;
    const activeShouldRecord = Boolean(record && isLoggedIn);
    if (!activeShouldRecord) {
      const cached = readCachedViewCount({ id: itemId, type });
      if (cached !== null) {
        setViewCount(cached);
        setLoading(false);
        return undefined;
      }
    }
    setLoading(true);

    const run = async () => {
      try {
        const data = activeShouldRecord
          ? await recordViewRequest({ id: itemId, type })
          : await fetchViewCountBatched({ id: itemId, type });
        if (!cancelled) {
          setViewCount(Number(data?.viewCount) || 0);
          setLoading(false);
        }
      } catch {
        if (cancelled) return;
        try {
          const data = await fetchViewCountBatched({ id: itemId, type });
          if (!cancelled) {
            setViewCount(Number(data?.viewCount) || 0);
            setLoading(false);
          }
        } catch {
          if (!cancelled) setLoading(false);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [itemId, type, isLoggedIn, record]);

  if (itemId == null || itemId === '' || !type) return null;

  const formatted = countFormatter(viewCount);

  if (variant === 'text') {
    if (loading) {
      return (
        <div
          className={`${className || 'view-count-text'} view-count-text--loading`}
          aria-busy="true"
          aria-hidden="true"
        >
          <SkeletonLoader variant="view-count-text" />
        </div>
      );
    }

    const label = t('views.times', { count: formatted });
    return (
      <div
        className={className || 'view-count-text'}
        role="status"
        aria-label={label}
      >
        {label}
    </div>
  );
  }

  if (loading) {
    return (
      <div
        className={`${className || 'movie-detail-action-btn movie-detail-action-btn-views'} view-count-icon--loading`}
        aria-busy="true"
        aria-hidden="true"
      >
        <SkeletonLoader variant="view-count-icon" />
      </div>
    );
  }

  return (
    <div
      className={className || 'movie-detail-action-btn movie-detail-action-btn-views'}
      role="status"
      aria-label={`Ko‘rishlar: ${formatted}`}
      title="Ko‘rishlar"
    >
      {iconKind === 'headphones' ? (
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
          <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
          <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
        </svg>
      ) : (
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
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
      <span className="movie-detail-action-count">{formatted}</span>
    </div>
  );
};

export default ViewCount;
