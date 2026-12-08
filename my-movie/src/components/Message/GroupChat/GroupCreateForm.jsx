import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkGroupUsernameAvailable } from '../../../api/groupsApi';
import { getShareUrl } from '../../../config/api';
import './GroupCreateForm.css';

const normalizeUsername = (raw) => (raw ?? '').trim().replace(/^@+/, '').trim();
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;
const NAME_MAX = 48;
const DESC_MAX = 200;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
const AVATAR_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const GroupCreateForm = React.forwardRef(({ onNext }, ref) => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const fileRef = useRef(null);
  const previewRef = useRef('');
  const pendingFileRef = useRef(null);
  const usernameTimerRef = useRef(null);
  const usernameReqIdRef = useRef(0);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [username, setUsername] = useState('');
  const [visibility, setVisibility] = useState('secret');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  /** idle | checking | available | taken | invalid */
  const [usernameStatus, setUsernameStatus] = useState('idle');
  const [usernameMessage, setUsernameMessage] = useState('');

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      if (usernameTimerRef.current) window.clearTimeout(usernameTimerRef.current);
    },
    []
  );

  const pickPhoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_MIME.has(file.type)) {
      setError(ru ? 'Выберите изображение' : 'Rasm tanlang');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError(ru ? 'Фото до 2 МБ' : 'Rasm 2 MB dan oshmasin');
      return;
    }
    setError('');
    pendingFileRef.current = file;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setPreview(url);
  };

  const runUsernameCheck = useCallback(async (value) => {
    const clean = normalizeUsername(value);
    if (!clean) {
      setUsernameStatus('idle');
      setUsernameMessage('');
      return;
    }
    if (clean.includes('-')) {
      setUsernameStatus('invalid');
      setUsernameMessage(ru ? 'Символ «-» нельзя' : '- belgi mumkin emas');
      return;
    }
    if (!USERNAME_RE.test(clean)) {
      setUsernameStatus('invalid');
      setUsernameMessage(ru ? '3–30 символа: буквы, цифры, _ или .' : '3–30 belgi: harf, raqam, _ yoki .');
      return;
    }

    const reqId = ++usernameReqIdRef.current;
    setUsernameStatus('checking');
    setUsernameMessage('');

    try {
      const data = await checkGroupUsernameAvailable(clean);
      if (reqId !== usernameReqIdRef.current) return;
      if (data?.available) {
        setUsernameStatus('available');
        setUsernameMessage(ru ? 'Это имя свободно' : 'Bu nom bo‘sh');
      } else {
        setUsernameStatus('taken');
        setUsernameMessage(ru ? 'Это имя занято' : 'Bu username band.');
      }
    } catch (err) {
      if (reqId !== usernameReqIdRef.current) return;
      setUsernameStatus('invalid');
      setUsernameMessage(err.message || (ru ? 'Не удалось проверить' : 'Tekshirib bo‘lmadi'));
    }
  }, [ru]);

  useEffect(() => {
    if (visibility !== 'public') {
      if (usernameTimerRef.current) window.clearTimeout(usernameTimerRef.current);
      setUsernameStatus('idle');
      setUsernameMessage('');
      return undefined;
    }

    if (usernameTimerRef.current) window.clearTimeout(usernameTimerRef.current);

    const clean = normalizeUsername(username);
    if (!clean) {
      setUsernameStatus('idle');
      setUsernameMessage('');
      return undefined;
    }

    setUsernameStatus('checking');
    setUsernameMessage('');
    usernameTimerRef.current = window.setTimeout(() => {
      runUsernameCheck(username);
    }, 350);

    return () => {
      if (usernameTimerRef.current) window.clearTimeout(usernameTimerRef.current);
    };
  }, [username, visibility, runUsernameCheck]);

  const usernameOk = visibility !== 'public' || usernameStatus === 'available';
  const canNext = Boolean(name.trim()) && usernameOk;
  const cleanUser = normalizeUsername(username);
  const shareUrl = cleanUser ? getShareUrl(`/${cleanUser}`) : '';
  const shareHost = shareUrl.replace(/^https?:\/\//i, '');

  React.useImperativeHandle(ref, () => ({
    getDraft: () => ({
      name: name.trim(),
      description: description.trim(),
      username: normalizeUsername(username),
      visibility,
      file: pendingFileRef.current,
    }),
  }));

  const handleNext = () => {
    if (!canNext) return;
    setError('');
    onNext?.();
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const area = document.createElement('textarea');
      area.value = shareUrl;
      area.setAttribute('readonly', '');
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const usernameFieldClass = [
    'group-create-field',
    'is-user',
    usernameStatus === 'taken' || usernameStatus === 'invalid' ? 'is-bad' : '',
    usernameStatus === 'available' ? 'is-ok' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="group-create-form">
      <button
        type="button"
        className={`group-create-photo${preview ? ' has-img' : ''}`}
        aria-label={ru ? 'Добавить фото' : 'Rasm qo‘shish'}
        onClick={() => fileRef.current?.click()}
      >
        {preview ? (
          <img src={preview} alt="" className="group-create-photo-img" />
        ) : (
          <i className="fa-solid fa-camera" aria-hidden="true" />
        )}
        <span className="group-create-photo-plus" aria-hidden="true">+</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept={AVATAR_ACCEPT}
        hidden
        onChange={pickPhoto}
      />

      <label className="group-create-field">
        <span className="group-create-field-label">{ru ? 'Название группы' : 'Guruh nomi'}</span>
        <input
          type="text"
          className="group-create-field-input"
          value={name}
          onChange={(event) => setName(event.target.value.slice(0, NAME_MAX))}
          autoComplete="off"
          maxLength={NAME_MAX}
        />
        <span className="group-create-field-count">{name.length} / {NAME_MAX}</span>
      </label>

      <label className="group-create-field">
        <span className="group-create-field-label">{ru ? 'Описание (необязательно)' : 'Tavsif (ixtiyoriy)'}</span>
        <input
          type="text"
          className="group-create-field-input"
          value={description}
          onChange={(event) => setDescription(event.target.value.slice(0, DESC_MAX))}
          autoComplete="off"
          maxLength={DESC_MAX}
        />
      </label>

      <p className="group-create-section">{ru ? 'Тип группы' : 'Guruh turi'}</p>
      <div className="group-create-types" role="radiogroup" aria-label={ru ? 'Тип группы' : 'Guruh turi'}>
        <button
          type="button"
          role="radio"
          aria-checked={visibility === 'public'}
          className={`group-create-type${visibility === 'public' ? ' is-on' : ''}`}
          onClick={() => setVisibility('public')}
        >
          <span className="group-create-type-icon" aria-hidden="true">
            <i className="fa-solid fa-globe" />
          </span>
          <span className="group-create-type-copy">
            <strong>{ru ? 'Публичная' : 'Ommaviy'}</strong>
            <span>
              {ru
                ? 'Все могут найти и вступить. Видна в поиске. Нужен username.'
                : 'Hamma topa oladi va qo‘shila oladi. Qidiruvda ko‘rinadi. Username kerak.'}
            </span>
          </span>
          <span className="group-create-type-radio" aria-hidden="true" />
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={visibility === 'secret'}
          className={`group-create-type${visibility === 'secret' ? ' is-on' : ''}`}
          onClick={() => setVisibility('secret')}
        >
          <span className="group-create-type-icon" aria-hidden="true">
            <i className="fa-solid fa-lock" />
          </span>
          <span className="group-create-type-copy">
            <strong>{ru ? 'Секретная' : 'Maxfiy'}</strong>
            <span>
              {ru
                ? 'Вступление только по ссылке. В поиске не видна.'
                : 'Faqat havola orqali qo‘shiladi. Qidiruvda ko‘rinmaydi.'}
            </span>
          </span>
          <span className="group-create-type-radio" aria-hidden="true" />
        </button>
      </div>

      {visibility === 'public' ? (
        <>
          <label className={usernameFieldClass}>
            <span className="group-create-field-label">Username</span>
            <span className="group-create-user-row">
              <span className="group-create-user-at" aria-hidden="true">@</span>
              <input
                type="text"
                className="group-create-field-input"
                value={username}
                onChange={(event) =>
                  setUsername(event.target.value.replace(/^@+/, '').replace(/\s/g, ''))
                }
                autoComplete="off"
              />
              <span className="group-create-username-trailing" aria-hidden="true">
                {usernameStatus === 'checking' ? (
                  <span className="group-create-username-loader" />
                ) : null}
                {usernameStatus === 'available' ? (
                  <svg className="group-create-username-ok" viewBox="0 0 24 24" width="18" height="18">
                    <path
                      fill="currentColor"
                      d="M9.55 18l-5.7-5.7 1.4-1.45 4.3 4.3L18.7 6.4l1.4 1.4z"
                    />
                  </svg>
                ) : null}
                {usernameStatus === 'taken' || usernameStatus === 'invalid' ? (
                  <svg className="group-create-username-bad" viewBox="0 0 24 24" width="18" height="18">
                    <path
                      fill="currentColor"
                      d="M18.3 5.71L12 12l6.3 6.29-1.41 1.42L10.59 13.4 4.3 19.71 2.89 18.3 9.18 12 2.89 5.71 4.3 4.29l6.29 6.3 6.29-6.3z"
                    />
                  </svg>
                ) : null}
              </span>
            </span>
            {usernameMessage ? (
              <span
                className={
                  usernameStatus === 'available'
                    ? 'group-create-username-hint is-ok'
                    : 'group-create-username-hint is-bad'
                }
              >
                {usernameStatus === 'available' ? '✓ ' : ''}
                {usernameMessage}
              </span>
            ) : null}
          </label>

          {usernameStatus === 'available' && shareHost ? (
            <div className="group-create-link">
              <p className="group-create-section">{ru ? 'Ссылка группы' : 'Guruh havolasi'}</p>
              <div className="group-create-link-card">
                <p className="group-create-link-url">
                  <i className="fa-solid fa-link" aria-hidden="true" />
                  <span>{shareHost}</span>
                </p>
                <button type="button" className="group-create-link-copy" onClick={copyLink}>
                  <i className="fa-regular fa-copy" aria-hidden="true" />
                  {copied
                    ? (ru ? 'Скопировано' : 'Nusxa olindi')
                    : (ru ? 'Копировать' : 'Nusxa olish')}
                </button>
              </div>
              <p className="group-create-link-note">
                {ru
                  ? 'Все найдут группу по этой ссылке или @username.'
                  : 'Hamma shu havola yoki @username orqali topa oladi.'}
              </p>
            </div>
          ) : null}
        </>
      ) : null}

      {error ? <p className="group-create-error">{error}</p> : null}

      <button
        type="button"
        className="group-create-save"
        onClick={handleNext}
        disabled={!canNext}
      >
        {ru ? 'Далее' : 'Oldinga'}
      </button>
    </div>
  );
});

GroupCreateForm.displayName = 'GroupCreateForm';

export default GroupCreateForm;
