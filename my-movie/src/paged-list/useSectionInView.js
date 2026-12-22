import { useEffect, useRef, useState } from 'react';

export function useSectionInView(ref, inheritedVisibility) {
  const [visible, setVisible] = useState(false);
  const observation = useRef(null);
  useEffect(() => {
    if (inheritedVisibility !== undefined) {
      observation.current?.observer?.disconnect();
      observation.current = null;
      return;
    }
    const node = ref.current;
    if (observation.current?.node === node) return;
    observation.current?.observer?.disconnect();
    observation.current = { node };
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
        setVisible(entries.some((entry) => entry.isIntersecting));
      }
    }, { rootMargin: '250px 0px' });
    observation.current.observer = observer;
    observer.observe(node);
  });
  useEffect(() => () => {
    observation.current?.observer?.disconnect();
    observation.current = null;
  }, []);
  return inheritedVisibility ?? visible;
}
