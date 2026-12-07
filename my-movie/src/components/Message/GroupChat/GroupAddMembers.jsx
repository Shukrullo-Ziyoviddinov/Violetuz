import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchGroupMemberCandidates } from '../../../api/groupsApi';
import { fetchUserLookup } from '../../../api/userLookupApi';
import ScrollTouch from '../../ScrollTouch/ScrollTouch';
import SemicircleLoader from '../../SemicircleLoader/SemicircleLoader';
import './GroupAddMembers.css';

const SEARCH_WAIT_MS = 350;

const normalizeQuery = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s/g, '');

const GroupAddMembers = () => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const timerRef = useRef(null);
  const abortRef = useRef(null);
  const reqIdRef = useRef(0);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [selected, setSelected] = useState([]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      abortRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const rows = await fetchGroupMemberCandidates();
        if (!alive) return;
        setSuggested(rows);
      } catch {
        if (!alive) return;
        setSuggested([]);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const clean = normalizeQuery(query);

    if (timerRef.current) window.clearTimeout(timerRef.current);
    abortRef.current?.abort();

    if (!clean) {
      reqIdRef.current += 1;
      setSearching(false);
      setHits([]);
      return undefined;
    }

    const reqId = ++reqIdRef.current;
    setSearching(true);
    timerRef.current = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const rows = await fetchUserLookup(clean, controller.signal);
        if (reqId !== reqIdRef.current) return;
        setHits(Array.isArray(rows) ? rows.filter((item) => item?.id) : []);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        if (reqId !== reqIdRef.current) return;
        setHits([]);
      } finally {
        if (reqId === reqIdRef.current) setSearching(false);
      }
    }, SEARCH_WAIT_MS);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [query]);

  const selectedIds = new Set(selected.map((item) => item.id));
  const searchingLabel = ru ? 'Идёт поиск' : 'Qidirilmoqda';
  const list = normalizeQuery(query) ? hits : suggested;

  const pickUser = (person) => {
    if (!person?.id || selectedIds.has(person.id)) return;
    setSelected((prev) => [...prev, person]);
  };

  const dropUser = (id) => {
    setSelected((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="group-add-members">
      <div className="group-add-members-search-wrap">
        <input
          type="text"
          className="group-add-members-search"
          value={query}
          onChange={(event) =>
            setQuery(event.target.value.replace(/^@+/, '').replace(/\s/g, ''))
          }
          placeholder={ru ? 'Поиск участников' : 'A‘zo qidirish'}
          autoComplete="off"
          enterKeyHint="search"
        />
        {query ? (
          <span className="group-add-members-search-trailing">
            <button
              type="button"
              className="group-add-members-search-clear"
              aria-label={ru ? 'Очистить' : 'Tozalash'}
              onClick={() => setQuery('')}
            >
              ×
            </button>
          </span>
        ) : null}
      </div>

      {selected.length ? (
        <div className="group-add-picked-wrap">
          <ScrollTouch className="group-add-picked">
            {selected.map((person) => (
              <div key={person.id} className="group-add-picked-item">
                <div className="group-add-picked-avatar-wrap">
                  {person.avatar ? (
                    <img src={person.avatar} alt="" className="group-add-picked-avatar" />
                  ) : (
                    <span className="group-add-picked-avatar is-fallback" aria-hidden="true">
                      {(person.name || person.username || '?').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <button
                    type="button"
                    className="group-add-picked-remove"
                    aria-label={ru ? 'Убрать' : 'Olib tashlash'}
                    onClick={() => dropUser(person.id)}
                  >
                    ×
                  </button>
                </div>
                <span className="group-add-picked-name">
                  {person.name || person.username}
                </span>
              </div>
            ))}
          </ScrollTouch>
        </div>
      ) : null}

      {searching ? (
        <div className="group-add-members-loading">
          <SemicircleLoader label={searchingLabel} />
          <p className="group-add-members-loading-text">{searchingLabel}</p>
        </div>
      ) : null}

      <div className="group-add-members-list">
        {!searching && normalizeQuery(query) && hits.length === 0 ? (
          <p className="group-add-members-empty">
            {ru ? 'Никого не найдено' : 'Hech kim topilmadi'}
          </p>
        ) : null}
        {!searching
          ? list.map((person) => (
              <button
                key={person.id}
                type="button"
                className={`group-add-member${selectedIds.has(person.id) ? ' is-picked' : ''}`}
                onClick={() => pickUser(person)}
              >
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
              </button>
            ))
          : null}
      </div>

      <button type="button" className="group-add-members-save">
        {ru ? 'Сохранить' : 'Saqlash'}
      </button>
    </div>
  );
};

export default GroupAddMembers;
