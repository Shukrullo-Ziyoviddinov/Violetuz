import { useEffect, useRef, useState } from 'react';
import { findNearestScrollRoot } from './scrollRoot';

export function useSectionInView(
  ref,
  inheritedVisibility,
  { once = false, rootMargin = '250px 0px', useNearestScrollRoot = false } = {}
) {
  const [visible, setVisible] = useState(false);
  const latchedRef = useRef(false);
  if (once && (inheritedVisibility || visible)) {
    latchedRef.current = true;
  }
  const observation = useRef(null);
  useEffect(() => {
    if (inheritedVisibility !== undefined) {
      observation.current?.observer?.disconnect();
      observation.current = null;
      return;
    }
    if (once && latchedRef.current) {
      observation.current?.observer?.disconnect();
      observation.current = null;
      return;
    }
    const node = ref.current;
    const root = useNearestScrollRoot ? findNearestScrollRoot(node) : null;
    if (
      observation.current?.node === node &&
      observation.current?.root === root &&
      observation.current?.rootMargin === rootMargin
    ) {
      return;
    }
    observation.current?.observer?.disconnect();
    observation.current = { node, root, rootMargin };
    if (!node) {
      setVisible(false);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (observation.current?.observer === observer) {
        const isIntersecting = entries.some((entry) => entry.isIntersecting);
        if (once) {
          if (isIntersecting) {
            setVisible(true);
            observer.disconnect();
            observation.current = null;
          }
          return;
        }
        setVisible(isIntersecting);
      }
    }, { root, rootMargin });
    observation.current.observer = observer;
    observer.observe(node);
  });
  useEffect(() => () => {
    observation.current?.observer?.disconnect();
    observation.current = null;
  }, []);
  if (inheritedVisibility !== undefined) {
    return once ? Boolean(latchedRef.current || inheritedVisibility) : inheritedVisibility;
  }
  return once ? Boolean(latchedRef.current || visible) : visible;
}
