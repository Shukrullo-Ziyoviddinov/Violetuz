import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './GroupCreateForm.css';

const GroupCreateForm = () => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const fileRef = useRef(null);
  const previewRef = useRef('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [visibility, setVisibility] = useState('secret');
  const [preview, setPreview] = useState('');

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    []
  );

  const pickPhoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setPreview(url);
  };

  return (
    <div className="group-create-form">
      <div className="group-create-identity">
        <button
          type="button"
          className="group-create-photo"
          aria-label={ru ? 'Добавить фото' : 'Rasm qo‘shish'}
          onClick={() => fileRef.current?.click()}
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
          accept="image/*"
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
        />
      </div>

      <div className="group-create-visibility" role="radiogroup" aria-label={ru ? 'Тип группы' : 'Guruh turi'}>
        <button
          type="button"
          role="radio"
          aria-checked={visibility === 'secret'}
          className={`group-create-choice${visibility === 'secret' ? ' is-on' : ' is-dim'}`}
          onClick={() => setVisibility('secret')}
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
        >
          <span className="group-create-radio" aria-hidden="true" />
          <span className="group-create-choice-label">{ru ? 'Публичная' : 'Ommaviy'}</span>
        </button>
      </div>

      {visibility === 'public' ? (
        <input
          type="text"
          className="group-create-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder={ru ? 'Имя пользователя' : 'Username'}
          autoComplete="off"
        />
      ) : null}

      <button type="button" className="group-create-save">
        {ru ? 'Сохранить' : 'Saqlash'}
      </button>
    </div>
  );
};

export default GroupCreateForm;
