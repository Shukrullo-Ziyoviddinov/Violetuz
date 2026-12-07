import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchUserLookup } from '../../../api/userLookupApi';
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

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      abortRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    const clean = normalizeQuery(query);

    if (timerRef.current) window.clearTimeout(timerRef.current);
    abortRef.current?.abort();

    if (!clean) {
      reqIdRef.current += 1;
      setSearching(false);
      return undefined;
    }

    const reqId = ++reqIdRef.current;
    setSearching(true);
    timerRef.current = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        await fetchUserLookup(clean, controller.signal);
      } catch (err) {
        if (err?.name === 'AbortError') return;
      } finally {
        if (reqId === reqIdRef.current) setSearching(false);
      }
    }, SEARCH_WAIT_MS);

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [query]);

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
        {searching ? (
          <span className="group-add-members-search-trailing" aria-hidden="true">
            <span className="group-add-members-loader" />
          </span>
        ) : null}
      </div>

      {searching ? (
        <p className="group-add-members-hint">{ru ? 'Идёт поиск' : 'Qidirilmoqda'}</p>
      ) : null}

      <div className="group-add-members-list" />

      <button type="button" className="group-add-members-save">
        {ru ? 'Сохранить' : 'Saqlash'}
      </button>
    </div>
  );
};

export default GroupAddMembers;
