import React from 'react';
import SkeletonLoader from './SkeletonLoader/SkeletonLoader';
import './RoutePageSkeleton.css';

export default function RoutePageSkeleton({ pathname = '' }) {
  const isDetail = /^\/movie\/[^/]+\/?$/i.test(pathname);
  const isMusic = pathname.startsWith('/music');

  return (
    <div className="route-page-skeleton" role="status" aria-label="Sahifa yuklanmoqda" aria-busy="true">
      <div className={`route-page-skeleton__hero${isDetail ? ' route-page-skeleton__hero--detail' : ''}`}>
        <SkeletonLoader variant="block" />
      </div>
      <div className="route-page-skeleton__body">
        <SkeletonLoader variant="block" className="route-page-skeleton__title" />
        <SkeletonLoader variant="block" className="route-page-skeleton__subtitle" />
        <div className="route-page-skeleton__cards">
          {Array.from({ length: isMusic ? 6 : 5 }, (_, index) => (
            <div className="route-page-skeleton__card" key={index}>
              <SkeletonLoader variant="block" className="route-page-skeleton__poster" />
              <SkeletonLoader variant="block" className="route-page-skeleton__caption" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
