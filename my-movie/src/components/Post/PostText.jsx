import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getLocalizedText } from '../../utils/utils';
import PostTextModal from './PostTextModal';

const PostText = ({ text, hasMedia = false, lines }) => {
  const { t, i18n } = useTranslation();
  const lang = String(i18n.language || 'uz').slice(0, 2);
  const body = String(getLocalizedText(text, lang) || '').trim();
  const textRef = useRef(null);
  const [overflows, setOverflows] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const node = textRef.current;
    if (!node) return undefined;
    const measure = () => {
      setOverflows(node.scrollHeight > node.clientHeight + 1);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [body, hasMedia, lines]);

  if (!body) return null;

  return (
    <div className="channel-post-body">
      <p
        ref={textRef}
        className={`channel-post-text${Number(lines) === 1 ? ' channel-post-text--one' : hasMedia ? ' channel-post-text--media' : ' channel-post-text--plain'}`}
      >
        {body}
      </p>
      {overflows ? (
        <button
          type="button"
          className="channel-post-more"
          onClick={(event) => {
            event.stopPropagation();
            setModalOpen(true);
          }}
        >
          {t('channel.more', 'Ko‘proq')}
        </button>
      ) : null}
      <PostTextModal open={modalOpen} text={body} onClose={() => setModalOpen(false)} />
    </div>
  );
};

export default PostText;
