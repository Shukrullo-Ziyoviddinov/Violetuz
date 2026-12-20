import React, { useEffect, useRef, useState } from 'react';
import { useHomeResourceRequest } from '../context/HomeResourcesContext';
import { useSectionInView } from '../paged-list/useSectionInView';
import { DeferredSectionContext } from '../context/DeferredSectionContext';

export const HOME_BLOCK_RESOURCES = {
  movieCards: ['movieCards'],
  videoBanner: ['videoBanners'],
};

export default function DeferredHomeBlock({ children, resources, className, placeholder = <div aria-hidden="true" style={{ minHeight: 220 }} /> }) {
  const ref = useRef(null);
  const visible = useSectionInView(ref);
  const [activated, setActivated] = useState(false);
  useEffect(() => {
    if (visible) setActivated(true);
  }, [visible]);
  const active = activated || visible;
  useHomeResourceRequest(active ? resources : null);

  return (
    <div ref={ref} className={className}>
      <DeferredSectionContext.Provider value={visible}>
        {active ? children : placeholder}
      </DeferredSectionContext.Provider>
    </div>
  );
}
