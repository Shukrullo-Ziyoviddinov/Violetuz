import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchGroupMemberCandidates } from '../../../api/groupsApi';
import './GroupAddMembers.css';

const GroupAddMembers = () => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const rows = await fetchGroupMemberCandidates();
        if (!alive) return;
        setItems(rows);
      } catch {
        if (!alive) return;
        setItems([]);
        setError(ru ? 'Список не загрузился' : 'Ro‘yxat yuklanmadi');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, [ru]);

  return (
    <div className="group-add-members">
      <input
        type="search"
        className="group-add-members-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={ru ? 'Поиск участников' : 'A‘zo qidirish'}
        autoComplete="off"
        enterKeyHint="search"
      />

      <div className="group-add-members-list">
        {loading ? (
          <p className="group-add-members-empty">{ru ? 'Загрузка…' : 'Yuklanmoqda…'}</p>
        ) : error ? (
          <p className="group-add-members-empty">{error}</p>
        ) : items.length === 0 ? (
          <p className="group-add-members-empty">
            {ru ? 'Пока некого добавить' : 'Hozircha qo‘shiladigan odam yo‘q'}
          </p>
        ) : (
          items.map((person) => (
            <div key={person.id} className="group-add-member">
              {person.avatar ? (
                <img src={person.avatar} alt="" className="group-add-member-avatar" />
              ) : (
                <span className="group-add-member-avatar is-fallback" aria-hidden="true">
                  {(person.name || person.username || '?').slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="group-add-member-copy">
                <span className="group-add-member-name">{person.name || person.username}</span>
                {person.username ? (
                  <span className="group-add-member-username">@{person.username}</span>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>

      <button type="button" className="group-add-members-save">
        {ru ? 'Сохранить' : 'Saqlash'}
      </button>
    </div>
  );
};

export default GroupAddMembers;
