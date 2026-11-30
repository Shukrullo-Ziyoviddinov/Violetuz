import React, { useEffect, useState } from 'react';
import './ChatMuteModal.css';

const clockOf = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const sameDay = (left, right) => left.getFullYear() === right.getFullYear()
  && left.getMonth() === right.getMonth()
  && left.getDate() === right.getDate();

const untilLabel = (hours, ru) => {
  const end = new Date(Date.now() + hours * 60 * 60 * 1000);
  const time = clockOf(end);
  const today = sameDay(end, new Date());
  if (ru) return today ? `До ${time} сегодня` : `До ${time} завтра`;
  return today ? `Bugun ${time} gacha` : `Ertaga ${time} gacha`;
};

const ChatMuteModal = ({ lang, peerName = '', onClose }) => {
  const ru = lang === 'ru';
  const name = peerName || (ru ? 'Собеседник' : 'Suhbatdosh');
  const [duration, setDuration] = useState('8h');
  const [roomInvites, setRoomInvites] = useState(true);
  const [showText, setShowText] = useState(false);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const options = [
    { id: '1h', label: ru ? '1 час' : '1 soat' },
    { id: '8h', label: ru ? '8 часов' : '8 soat', hint: untilLabel(8, ru) },
    { id: '1w', label: ru ? '1 неделя' : '1 hafta' },
    { id: 'forever', label: ru ? 'Всегда' : 'Doimiy', hint: ru ? 'Пока сами не включите' : 'O‘zingiz yoqquncha' },
  ];

  return (
    <section className="chat-mute" role="dialog" aria-modal="true" aria-labelledby="chat-mute-title">
      <h2 id="chat-mute-title" className="chat-mute-title">{ru ? 'Отключить звук' : 'Ovozsiz qilish'}</h2>
      <p className="chat-mute-lead">
        {ru ? `${name} не будет присылать уведомления` : `${name} xabarlari bildirishnoma chiqarmaydi`}
      </p>
      <div className="chat-mute-options" role="radiogroup" aria-label={ru ? 'Срок' : 'Muddat'}>
        {options.map((item) => {
          const on = duration === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={on}
              className="chat-mute-option"
              onClick={() => setDuration(item.id)}
            >
              <span className="chat-mute-copy">
                <strong>{item.label}</strong>
                {item.hint ? <span>{item.hint}</span> : null}
              </span>
              <span className={`chat-mute-radio${on ? ' is-on' : ''}`} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <button type="button" className="chat-mute-row" onClick={() => setRoomInvites((value) => !value)}>
        <span className="chat-mute-copy">
          <strong>{ru ? 'Приглашения в комнату' : 'Xona takliflari kelsin'}</strong>
          <span>{ru ? 'Приглашения смотреть вместе останутся со звуком' : 'Birga ko‘rish takliflari ovozsiz bo‘lmaydi'}</span>
        </span>
        <span className={`chat-mute-switch${roomInvites ? ' is-on' : ''}`} aria-hidden="true" />
      </button>
      <button type="button" className="chat-mute-row" onClick={() => setShowText((value) => !value)}>
        <span className="chat-mute-copy">
          <strong>{ru ? 'Показывать текст сообщения' : 'Xabar matnini ko‘rsatish'}</strong>
          <span>{ru ? 'В уведомлении не будет текста' : 'Bildirishnoma ichida matn bo‘lmaydi'}</span>
        </span>
        <span className={`chat-mute-switch${showText ? ' is-on' : ''}`} aria-hidden="true" />
      </button>
      <button type="button" className="chat-mute-save" onClick={() => onClose?.()}>
        {ru ? 'Отключить звук' : 'Ovozsiz qilish'}
      </button>
    </section>
  );
};

export default ChatMuteModal;
