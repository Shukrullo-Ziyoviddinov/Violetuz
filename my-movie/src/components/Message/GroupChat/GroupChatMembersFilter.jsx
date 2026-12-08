import React from 'react';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import './GroupChatMembersFilter.css';

const FILTERS = [
  { id: 'all', uz: 'Hammasi', ru: 'Все' },
  { id: 'admins', uz: 'Adminlar', ru: 'Админы' },
  { id: 'online', uz: 'Onlinelar', ru: 'Онлайн' },
];

const GroupChatMembersFilter = ({
  lang,
  memberCount = 0,
  onlineCount = 0,
  adminCount = 0,
  active = 'all',
  onChange,
}) => {
  const ru = lang === 'ru';
  const count = Number(memberCount) || 0;
  const live = Number(onlineCount) || 0;
  const admins = Number(adminCount) || 0;

  return (
    <div className="group-chat-members-filter">
      <ScrollTouch
        className="group-chat-members-filter-scroll"
        role="tablist"
        aria-label={ru ? 'Фильтр участников' : 'A’zolar filteri'}
      >
        {FILTERS.map((row) => {
          const selected = row.id === active;
          const label = ru ? row.ru : row.uz;
          return (
            <button
              key={row.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`group-chat-members-filter-btn${selected ? ' is-active' : ''}`}
              onClick={() => onChange?.(row.id)}
            >
              {row.id === 'all' ? `${label} ${count}` : row.id === 'online' ? `${label} ${live}` : row.id === 'admins' ? `${label} ${admins}` : label}
            </button>
          );
        })}
      </ScrollTouch>
    </div>
  );
};

export default GroupChatMembersFilter;
