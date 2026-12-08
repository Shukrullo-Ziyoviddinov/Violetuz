import React from 'react';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import './GroupChatInfoFilter.css';

const FILTERS = [
  { id: 'members', uz: 'A’zolar', ru: 'Участники' },
  { id: 'films', uz: 'Kinolar', ru: 'Фильмы' },
  { id: 'videos', uz: 'Videolar', ru: 'Видео' },
  { id: 'photos', uz: 'Rasmlar', ru: 'Фото' },
  { id: 'links', uz: 'Havola', ru: 'Ссылки' },
];

const GroupChatInfoFilter = ({ lang, memberCount = 0 }) => {
  const ru = lang === 'ru';
  const count = Number(memberCount) || 0;

  return (
    <div className="group-chat-info-filter">
      <ScrollTouch
        className="group-chat-info-filter-scroll"
        role="tablist"
        aria-label={ru ? 'Фильтр группы' : 'Guruh filteri'}
      >
        {FILTERS.map((row) => {
          const active = row.id === 'members';
          const label = ru ? row.ru : row.uz;
          return (
            <button
              key={row.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`group-chat-info-filter-btn${active ? ' is-active' : ''}`}
            >
              {row.id === 'members' ? `${label} ${count}` : label}
            </button>
          );
        })}
      </ScrollTouch>
    </div>
  );
};

export default GroupChatInfoFilter;
