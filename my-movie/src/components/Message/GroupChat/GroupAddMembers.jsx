import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createGroupRequest, fetchGroupMemberCandidates } from '../../../api/groupsApi';
import { uploadFileDirectToR2 } from '../../../api/uploadsApi';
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

const GroupAddMembers = ({ getDraft, onCreated }) => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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
    if (!clean) {
      setSearching(false);
      setHits([]);
      return undefined;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const rows = await fetchUserLookup(clean, controller.signal);
        if (controller.signal.aborted) return;
        setHits(Array.isArray(rows) ? rows.filter((item) => item?.id) : []);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setHits([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, SEARCH_WAIT_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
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

  const handleSave = async () => {
    if (saving) return;
    const draft = getDraft?.();
    const name = String(draft?.name || '').trim();
    if (!name) {
      setError(ru ? 'Введите название группы' : 'Guruh nomini kiriting');
      return;
    }
    setSaving(true);
    setError('');
    try {
      let avatar = '';
      if (draft.file) {
        const { publicUrl } = await uploadFileDirectToR2({
          folder: 'groups',
          file: draft.file,
        });
        avatar = publicUrl;
      }
      await createGroupRequest({
        name,
        description: String(draft.description || '').trim(),
        visibility: draft.visibility === 'public' ? 'public' : 'secret',
        username: draft.username || '',
        avatar,
        memberIds: selected.map((item) => item.id),
      });
      onCreated?.();
    } catch (err) {
      setError(err?.message || (ru ? 'Не удалось сохранить' : 'Saqlab bo‘lmadi'));
      setSaving(false);
    }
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
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M18.3 5.71L12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.3 19.71 2.89 18.3 9.18 12 2.89 5.71 4.3 4.29l6.29 6.3 6.29-6.3z"
                />
              </svg>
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

      {error ? <p className="group-add-members-error">{error}</p> : null}

      <button
        type="button"
        className="group-add-members-save"
        onClick={handleSave}
        disabled={saving}
      >
        {saving
          ? ru
            ? 'Сохранение…'
            : 'Saqlanmoqda…'
          : ru
            ? 'Сохранить'
            : 'Saqlash'}
      </button>
    </div>
  );
};

export default GroupAddMembers;
