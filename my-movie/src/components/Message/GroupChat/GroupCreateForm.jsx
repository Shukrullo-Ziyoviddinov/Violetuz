import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkGroupUsernameAvailable, createGroupRequest } from '../../../api/groupsApi';
import { uploadFileDirectToR2, deleteUpload } from '../../../api/uploadsApi';
import './GroupCreateForm.css';

const normalizeUsername = (raw) => (raw ?? '').trim().replace(/^@+/, '').trim();
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
const AVATAR_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const GroupCreateForm = ({ onCreated }) => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const fileRef = useRef(null);
  const previewRef = useRef('');
  const pendingFileRef = useRef(null);
  const usernameTimerRef = useRef(null);
  const usernameReqIdRef = useRef(0);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [visibility, setVisibility] = useState('secret');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
      setUsernameMessage('- belgi mumkun emas');
      return;
    }
    if (!USERNAME_RE.test(clean)) {
      setUsernameStatus('invalid');
      setUsernameMessage('3–30 belgi: harf, raqam, _ yoki .');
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
        setUsernameMessage("Username bo'sh");
      } else {
        setUsernameStatus('taken');
        setUsernameMessage('Bu username band.');
      }
    } catch (err) {
      if (reqId !== usernameReqIdRef.current) return;
      setUsernameStatus('invalid');
      setUsernameMessage(err.message || 'Tekshirib bo‘lmadi');
    }
  }, []);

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
  const canSave = Boolean(name.trim()) && usernameOk && !busy;

  const handleSave = async () => {
    if (!canSave) return;
    setError('');
    setBusy(true);
    let uploadedUrl = '';
    let created = false;

    try {
      if (pendingFileRef.current) {
        const { publicUrl } = await uploadFileDirectToR2({
          folder: 'groups',
          file: pendingFileRef.current,
        });
        uploadedUrl = publicUrl;
      }

      const payload = {
        name: name.trim(),
        visibility,
        avatar: uploadedUrl || '',
      };
      if (visibility === 'public') {
        payload.username = normalizeUsername(username);
      }

      const group = await createGroupRequest(payload);
      created = true;
      onCreated?.(group);
    } catch (err) {
      if (uploadedUrl) {
        try {
          await deleteUpload({ url: uploadedUrl });
        } catch {
          /* guruh saqlanmasa ham R2 tozalash ixtiyoriy */
        }
      }
      setError(err.message || (ru ? 'Не удалось создать группу' : 'Guruh yaratilmadi'));
    } finally {
      if (!created) setBusy(false);
    }
  };

  const usernameInputClass = [
    'group-create-username',
    'group-create-username--with-icon',
    usernameStatus === 'taken' || usernameStatus === 'invalid' ? 'is-bad' : '',
    usernameStatus === 'available' ? 'is-ok' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="group-create-form">
      <div className="group-create-identity">
        <button
          type="button"
          className="group-create-photo"
          aria-label={ru ? 'Добавить фото' : 'Rasm qo‘shish'}
          onClick={() => fileRef.current?.click()}
          disabled={busy}
        >
          {preview ? (
            <img src={preview} alt="" className="group-create-photo-img" />
          ) : (
            <i className="fa-solid fa-image" aria-hidden="true" />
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
        <input
          type="text"
          className="group-create-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={ru ? 'Название группы' : 'Guruh nomi'}
          autoComplete="off"
          maxLength={80}
          disabled={busy}
        />
      </div>

      <div className="group-create-visibility" role="radiogroup" aria-label={ru ? 'Тип группы' : 'Guruh turi'}>
        <button
          type="button"
          role="radio"
          aria-checked={visibility === 'secret'}
          className={`group-create-choice${visibility === 'secret' ? ' is-on' : ' is-dim'}`}
          onClick={() => setVisibility('secret')}
          disabled={busy}
        >
          <span className="group-create-radio" aria-hidden="true" />
          <span className="group-create-choice-label">{ru ? 'Секретная' : 'Maxfiy'}</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={visibility === 'public'}
          className={`group-create-choice${visibility === 'public' ? ' is-on' : ' is-dim'}`}
          onClick={() => setVisibility('public')}
          disabled={busy}
        >
          <span className="group-create-radio" aria-hidden="true" />
          <span className="group-create-choice-label">{ru ? 'Публичная' : 'Ommaviy'}</span>
        </button>
      </div>

      {visibility === 'public' ? (
        <div className="group-create-username-field">
          <div className="group-create-username-wrap">
            <input
              type="text"
              className={usernameInputClass}
              value={username}
              onChange={(event) =>
                setUsername(event.target.value.replace(/^@+/, '').replace(/\s/g, ''))
              }
              placeholder={ru ? 'Имя пользователя' : 'Username'}
              autoComplete="off"
              disabled={busy}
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
          </div>
          {usernameMessage ? (
            <p
              className={
                usernameStatus === 'available'
                  ? 'group-create-username-hint is-ok'
                  : 'group-create-username-hint is-bad'
              }
            >
              {usernameMessage}
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="group-create-error">{error}</p> : null}

      <button
        type="button"
        className="group-create-save"
        onClick={handleSave}
        disabled={!canSave}
      >
        {busy ? (ru ? 'Сохранение…' : 'Saqlanmoqda…') : ru ? 'Сохранить' : 'Saqlash'}
      </button>
    </div>
  );
};

export default GroupCreateForm;
