import React, { useCallback, useEffect, useRef, useState } from 'react';
import { checkGroupUsernameAvailable, updateGroupProfile } from '../../../api/groupsApi';
import { deleteUpload, uploadFileDirectToR2 } from '../../../api/uploadsApi';
import { getShareUrl } from '../../../config/api';
import './GroupCreateForm.css';
import './GroupChatEditGroupForm.css';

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

const initialsOf = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const copyText = async (value) => {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
};

const GroupChatEditGroupForm = ({
  lang,
  group,
  canSave = true,
  onChange,
  onSaved,
}) => {
  const ru = lang === 'ru';
  const groupId = String(group?.id || '').trim();
  const savedUser = normalizeUsername(group?.username);
  const fileRef = useRef(null);
  const previewRef = useRef('');
  const pendingFileRef = useRef(null);
  const usernameTimerRef = useRef(null);
  const usernameReqIdRef = useRef(0);

  const [name, setName] = useState(() => String(group?.name || '').trim());
  const [description, setDescription] = useState(() => String(group?.description || '').trim());
  const [username, setUsername] = useState(savedUser);
  const [visibility, setVisibility] = useState(group?.visibility === 'public' ? 'public' : 'secret');
  const [preview, setPreview] = useState(() => String(group?.avatar || '').trim());
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rotateBusy, setRotateBusy] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState(savedUser ? 'available' : 'idle');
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
    setRemoved(false);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setPreview(url);
  };

  const dropPhoto = () => {
    pendingFileRef.current = null;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = '';
    setPreview('');
    setRemoved(true);
    setError('');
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
    if (group?.visibility === 'public' && clean.toLowerCase() === savedUser.toLowerCase()) {
      setUsernameStatus('available');
      setUsernameMessage(ru ? 'Это имя свободно' : 'Bu nom bo‘sh');
      return;
    }

    const reqId = ++usernameReqIdRef.current;
    setUsernameStatus('checking');
    setUsernameMessage('');
    try {
      const data = await checkGroupUsernameAvailable(clean, groupId);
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
  }, [group?.visibility, groupId, ru, savedUser]);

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
    if (group?.visibility === 'public' && clean.toLowerCase() === savedUser.toLowerCase()) {
      setUsernameStatus('available');
      setUsernameMessage(ru ? 'Это имя свободно' : 'Bu nom bo‘sh');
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
  }, [group?.visibility, runUsernameCheck, ru, savedUser, username, visibility]);

  const usernameOk = visibility !== 'public' || usernameStatus === 'available';
  const canSubmit = Boolean(name.trim()) && usernameOk && canSave && !busy;
  const cleanUser = normalizeUsername(username);
  const secretToken = String(group?.secretToken || '').trim();
  const shareUrl = visibility === 'public' && cleanUser
    ? getShareUrl(`/${cleanUser}`)
    : visibility === 'secret' && secretToken
      ? getShareUrl(`/${secretToken}`)
      : '';
  const shareHost = shareUrl.replace(/^https?:\/\//i, '');
  const savedAvatar = String(group?.avatar || '').trim();
  const showPhoto = Boolean(preview);
  const showRemove = showPhoto || Boolean(savedAvatar && !removed);

  const dropOldAvatar = async (url) => {
    const src = String(url || '').trim();
    if (!src) return;
    try {
      await deleteUpload({ url: src });
    } catch (_err) {
      /* R2 dan o‘chirish ixtiyoriy. */
    }
  };

  const handleSave = async () => {
    if (!canSubmit || !groupId) return;
    setBusy(true);
    setError('');
    const oldAvatar = savedAvatar;
    let uploadedUrl = '';
    try {
      let avatar;
      if (pendingFileRef.current) {
        const { publicUrl } = await uploadFileDirectToR2({
          folder: 'groups',
          file: pendingFileRef.current,
        });
        uploadedUrl = publicUrl;
        avatar = publicUrl;
      } else if (removed) {
        avatar = '';
      }
      const row = await updateGroupProfile(groupId, {
        name: name.trim(),
        description: description.trim(),
        visibility,
        username: visibility === 'public' ? cleanUser : '',
        ...(avatar !== undefined ? { avatar } : {}),
      });
      if (avatar !== undefined && oldAvatar && oldAvatar !== avatar) {
        await dropOldAvatar(oldAvatar);
      }
      pendingFileRef.current = null;
      setRemoved(false);
      onChange?.(row);
      onSaved?.(row);
    } catch (err) {
      if (uploadedUrl) await dropOldAvatar(uploadedUrl);
      setError(err?.message || (ru ? 'Не удалось сохранить' : 'Saqlab bo‘lmadi'));
    } finally {
      setBusy(false);
    }
  };

  const rotateLink = async () => {
    if (!groupId || rotateBusy || visibility !== 'secret' || !canSave) return;
    setRotateBusy(true);
    setError('');
    try {
      const row = await updateGroupProfile(groupId, { rotateSecret: true });
      onChange?.(row);
    } catch (err) {
      setError(err?.message || (ru ? 'Не удалось обновить ссылку' : 'Havola yangilanmadi'));
    } finally {
      setRotateBusy(false);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    await copyText(shareUrl);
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
    <div className="group-create-form group-chat-edit-form">
      <div className="group-chat-edit-photo-wrap">
        <button
          type="button"
          className="group-chat-edit-photo-preview"
          aria-label={ru ? 'Загрузить фото' : 'Rasm yuklash'}
          onClick={() => fileRef.current?.click()}
        >
          {showPhoto ? (
            <img src={preview} alt="" className="group-chat-edit-photo-img" />
          ) : (
            <span className="group-chat-edit-photo-fallback">{initialsOf(name) || 'G'}</span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={AVATAR_ACCEPT}
          hidden
          onChange={pickPhoto}
        />
        <div className="group-chat-edit-photo-actions">
          <button
            type="button"
            className="group-chat-edit-photo-upload"
            onClick={() => fileRef.current?.click()}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none">
              <path
                d="M12 16V4m0 0l-4 4m4-4l4 4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M4 16.5V18a2 2 0 002 2h12a2 2 0 002-2v-1.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            {ru ? 'Загрузить фото' : 'Rasm yuklash'}
          </button>
          {showRemove ? (
            <button
              type="button"
              className="group-chat-edit-photo-remove"
              onClick={dropPhoto}
              aria-label={ru ? 'Удалить фото' : 'Rasmni o‘chirish'}
            >
              <i className="fa-solid fa-trash-can" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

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
        <span className="group-create-field-label">{ru ? 'Описание' : 'Tavsif'}</span>
        <textarea
          className="group-create-field-input group-chat-edit-desc"
          value={description}
          onChange={(event) => setDescription(event.target.value.slice(0, DESC_MAX))}
          maxLength={DESC_MAX}
          rows={3}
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
      ) : null}

      {visibility === 'secret' || shareHost ? (
        <div className="group-create-link">
          <p className="group-create-section">
            {visibility === 'secret'
              ? (ru ? 'Адрес группы' : 'Guruh manzili')
              : (ru ? 'Ссылка группы' : 'Guruh havolasi')}
          </p>
          <div className="group-create-link-card">
            {shareHost ? (
              <p className="group-create-link-url">
                <i className="fa-solid fa-link" aria-hidden="true" />
                <span>{shareHost}</span>
              </p>
            ) : (
              <p className="group-create-link-url">
                <i className="fa-solid fa-link" aria-hidden="true" />
                <span>
                  {ru
                    ? 'Ссылка появится после сохранения'
                    : 'Saqlashdan keyin manzil chiqadi'}
                </span>
              </p>
            )}
            <div className="group-chat-edit-link-actions">
              {shareHost ? (
                <button type="button" className="group-create-link-copy" onClick={copyLink}>
                  <i className="fa-regular fa-copy" aria-hidden="true" />
                  {copied
                    ? (ru ? 'Скопировано' : 'Nusxa olindi')
                    : (ru ? 'Копировать' : 'Nusxa olish')}
                </button>
              ) : null}
              {visibility === 'secret' && canSave && group?.visibility === 'secret' ? (
                <button
                  type="button"
                  className="group-chat-edit-link-refresh"
                  disabled={rotateBusy}
                  onClick={rotateLink}
                >
                  <i className="fa-solid fa-rotate" aria-hidden="true" />
                  {ru ? 'Обновить' : 'Yangilash'}
                </button>
              ) : null}
            </div>
          </div>
          <p className="group-create-link-note">
            {visibility === 'secret'
              ? (ru
                ? 'Если обновить ссылку, старая перестанет работать.'
                : 'Havolani yangilasangiz, eski havola ishlamay qoladi.')
              : (ru
                ? 'Все найдут группу по этой ссылке или @username.'
                : 'Hamma shu havola yoki @username orqali topa oladi.')}
          </p>
        </div>
      ) : null}

      <p className="group-chat-edit-foot-note">
        {ru
          ? 'Для публичной группы нужен username, иначе её не найти в поиске.'
          : 'Ommaviyga o‘tkazsangiz username kerak bo‘ladi va qidiruvda chiqadi.'}
      </p>

      {error ? <p className="group-create-error">{error}</p> : null}

      <button
        type="button"
        className="group-create-save"
        onClick={handleSave}
        disabled={!canSubmit}
      >
        {busy ? (ru ? 'Сохранение…' : 'Saqlanmoqda…') : (ru ? 'Сохранить' : 'Saqlash')}
      </button>
    </div>
  );
};

export default GroupChatEditGroupForm;
