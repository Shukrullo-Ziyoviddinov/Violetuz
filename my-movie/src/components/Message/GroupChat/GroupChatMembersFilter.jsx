import React from 'react';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import './GroupChatMembersFilter.css';

const FILTERS = [
  { id: 'all', uz: 'Hammasi', ru: 'Все' },
  { id: 'admins', uz: 'Adminlar', ru: 'Админы' },
  { id: 'online', uz: 'Onlinelar', ru: 'Онлайн' },
];

const GroupChatMembersFilter = ({ lang, memberCount = 0 }) => {
  const ru = lang === 'ru';
  const count = Number(memberCount) || 0;

  return (
    <div className="group-chat-members-filter">
      <ScrollTouch
        className="group-chat-members-filter-scroll"
        role="tablist"
        aria-label={ru ? 'Фильтр участников' : 'A’zolar filteri'}
      >
        {FILTERS.map((row) => {
          const active = row.id === 'all';
          const label = ru ? row.ru : row.uz;
          return (
            <button
              key={row.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`group-chat-members-filter-btn${active ? ' is-active' : ''}`}
            >
              {row.id === 'all' ? `${label} ${count}` : label}
            </button>
          );
        })}
      </ScrollTouch>
    </div>
  );
};

export default GroupChatMembersFilter;
