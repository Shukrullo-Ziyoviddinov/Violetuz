import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getLocalizedText } from '../../utils/utils';

const PostText = ({ text }) => {
  const { t, i18n } = useTranslation();
  const lang = String(i18n.language || 'uz').slice(0, 2);
  const body = String(getLocalizedText(text, lang) || '').trim();
  const textRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const node = textRef.current;
    if (!node || expanded) return undefined;
    const measure = () => {
      setOverflows(node.scrollHeight > node.clientHeight + 1);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [body, expanded]);

  if (!body) return null;

  return (
    <div className="channel-post-body">
      <p ref={textRef} className={`channel-post-text${expanded ? ' is-expanded' : ''}`}>
        {body}
      </p>
      {!expanded && overflows ? (
        <button
          type="button"
          className="channel-post-more"
          onClick={(event) => {
            event.stopPropagation();
            setExpanded(true);
          }}
        >
          {t('channel.more', 'Ko‘proq')}
        </button>
      ) : null}
    </div>
  );
};

export default PostText;
