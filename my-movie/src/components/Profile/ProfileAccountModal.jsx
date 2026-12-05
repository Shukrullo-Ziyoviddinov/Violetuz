import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { normalizeUsername } from '../../store/slices/userUtils';
import {
  emailChangeStartNew,
  emailChangeStartOld,
  emailChangeVerifyNew,
  emailChangeVerifyOld,
} from '../../api/authApi';
import './ProfileAccountModal.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isMobileSlide = () =>
  typeof window !== 'undefined' && window.innerWidth <= 768;

const formatUsername = (value) => {
  const raw = normalizeUsername(value);
  return raw ? `@${raw}` : '';
};

const copyOf = (ru) => ({
  title: ru ? 'Данные аккаунта' : 'Hisob ma‘lumotlari',
  oldTitle: ru ? 'Текущая почта' : 'Joriy gmail',
  newTitle: ru ? 'Новая почта' : 'Yangi gmail',
  newCodeTitle: ru ? 'Код новой почты' : 'Yangi gmail kodi',
  username: 'Username',
  name: ru ? 'Имя' : 'Ism',
  gmail: 'Gmail',
  edit: ru ? 'Изменить' : 'Tahrirlash',
  back: ru ? 'Назад' : 'Orqaga',
  oldHint: (email) => (ru
    ? `Введите 6-значный код, отправленный на ${email}`
    : `${email} manziliga yuborilgan 6 xonali kodni kiriting`),
  newHint: ru
    ? 'Введите новый Gmail. На него тоже придёт код.'
    : 'Yangi gmail manzilini kiriting. Unga ham kod yuboriladi.',
  newCodeHint: (email) => (ru
    ? `Введите 6-значный код, отправленный на ${email}`
    : `${email} manziliga yuborilgan 6 xonali kodni kiriting`),
  codeLabel: ru ? 'Код подтверждения' : 'Tasdiqlash kodi',
  confirm: ru ? 'Подтвердить' : 'Tasdiqlash',
  checking: ru ? 'Проверка...' : 'Tekshirilmoqda...',
  sendCode: ru ? 'Отправить код' : 'Kod yuborish',
  sending: ru ? 'Отправка...' : 'Yuborilmoqda...',
  update: ru ? 'Обновить Gmail' : 'Gmailni yangilash',
  updating: ru ? 'Обновление...' : 'Yangilanmoqda...',
  invalidEmail: ru ? 'Неверный адрес Gmail' : 'Gmail manzil noto‘g‘ri',
  sendFail: ru ? 'Код не отправлен' : 'Kod yuborilmadi',
  badCode: ru ? 'Неверный код' : 'Kod noto‘g‘ri',
});

const errorRu = (message) => {
  const raw = String(message || '').trim();
  if (raw.includes('Bu gmail orqali hisob yaratilgan')) return 'Через этот Gmail уже создан аккаунт';
  if (raw.includes('Avval joriy gmailni tasdiqlang')) return 'Сначала подтвердите текущий Gmail';
  if (raw.includes('Kod muddati tugagan')) return 'Срок кода истёк';
  if (raw.includes('Gmail manzil noto')) return 'Неверный адрес Gmail';
  if (raw.includes('Bu joriy gmail')) return 'Это текущий Gmail';
  if (raw.includes('Kod noto')) return 'Неверный код';
  if (raw.includes('Kod 6 raqam')) return 'Код должен состоять из 6 цифр';
  if (raw.includes('Tasdiqlash sessiyasi')) return 'Сессия подтверждения не найдена. Попробуйте снова';
  if (raw.includes('Foydalanuvchi topilmadi')) return 'Пользователь не найден';
  if (raw.includes('Juda ko')) return 'Слишком много неверных попыток';
  return raw;
};

const ProfileAccountModal = ({ closing = false, onClose, onExited, closeStepRef }) => {
  const { i18n } = useTranslation();
  const ru = String(i18n.language || '').startsWith('ru');
  const copy = copyOf(ru);
  const { profile, setProfile } = useAuth();
  const [entered, setEntered] = useState(false);
  const [step, setStep] = useState('details');
  const [code, setCode] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const exitedRef = useRef(false);
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;

  const slideIn = entered && !closing;

  const finishExit = () => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    onExitedRef.current?.();
  };

  useEffect(() => {
    let innerId = 0;
    const outerId = window.requestAnimationFrame(() => {
      innerId = window.requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      window.cancelAnimationFrame(outerId);
      window.cancelAnimationFrame(innerId);
    };
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(finishExit, reduced || !isMobileSlide() ? 0 : 380);
    return () => window.clearTimeout(id);
  }, [closing]);

  const handleTransitionEnd = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.propertyName !== 'transform') return;
    if (!closing || !isMobileSlide()) return;
    finishExit();
  };

  const goDetails = () => {
    setStep('details');
    setCode('');
    setNewEmail('');
    setPendingEmail('');
    setError('');
  };

  if (closeStepRef) closeStepRef.current = step !== 'details' ? goDetails : null;

  const startOld = async () => {
    setError('');
    setBusy(true);
    try {
      await emailChangeStartOld();
      setCode('');
      setStep('old-code');
    } catch (err) {
      setError(ru ? errorRu(err.message) || copy.sendFail : (err.message || copy.sendFail));
    } finally {
      setBusy(false);
    }
  };

  const submitOldCode = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await emailChangeVerifyOld({ code: code.trim() });
      setCode('');
      setNewEmail('');
      setStep('new-email');
    } catch (err) {
      setError(ru ? errorRu(err.message) || copy.badCode : (err.message || copy.badCode));
    } finally {
      setBusy(false);
    }
  };

  const submitNewEmail = async (event) => {
    event.preventDefault();
    setError('');
    const next = String(newEmail || '').trim();
    if (!EMAIL_RE.test(next)) {
      setError(copy.invalidEmail);
      return;
    }
    setBusy(true);
    try {
      const data = await emailChangeStartNew({ email: next });
      setPendingEmail(data?.email || next);
      setCode('');
      setStep('new-code');
    } catch (err) {
      setError(ru ? errorRu(err.message) || copy.sendFail : (err.message || copy.sendFail));
    } finally {
      setBusy(false);
    }
  };

  const submitNewCode = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await emailChangeVerifyNew({
        email: pendingEmail,
        code: code.trim(),
      });
      if (data?.user) setProfile(data.user);
      goDetails();
    } catch (err) {
      setError(ru ? errorRu(err.message) || copy.badCode : (err.message || copy.badCode));
    } finally {
      setBusy(false);
    }
  };

  const title =
    step === 'details'
      ? copy.title
      : step === 'old-code'
        ? copy.oldTitle
        : step === 'new-email'
          ? copy.newTitle
          : copy.newCodeTitle;

  return (
    <>
      <div className="profile-account-backdrop" onClick={onClose} />
      <div
        className={`profile-account-modal${slideIn ? ' profile-account-modal--in' : ''}`}
        onTransitionEnd={handleTransitionEnd}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-account-title"
      >
        <div className="profile-info-modal-header profile-account-header">
          <button
            type="button"
            className="profile-info-back"
            onClick={step === 'details' ? onClose : goDetails}
            aria-label={copy.back}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <h2 id="profile-account-title" className="profile-info-modal-title">
            {title}
          </h2>
          <span className="profile-info-header-spacer" aria-hidden="true" />
        </div>

        <div className="profile-account-body">
          {step === 'details' ? (
            <>
              <div className="profile-account-row">
                <span className="profile-account-label">{copy.username}</span>
                <span className="profile-account-value">{formatUsername(profile?.username) || '—'}</span>
              </div>
              <div className="profile-account-row">
                <span className="profile-account-label">{copy.name}</span>
                <span className="profile-account-value">{profile?.name || '—'}</span>
              </div>
              <div className="profile-account-row">
                <span className="profile-account-label">{copy.gmail}</span>
                <span className="profile-account-value">{profile?.email || '—'}</span>
                <button
                  type="button"
                  className="profile-account-edit"
                  onClick={startOld}
                  disabled={busy || !profile?.email}
                >
                  {busy ? '...' : copy.edit}
                </button>
              </div>
              {error ? <p className="profile-account-error">{error}</p> : null}
            </>
          ) : null}

          {step === 'old-code' ? (
            <form className="profile-account-form" onSubmit={submitOldCode}>
              <p className="profile-account-hint">
                {copy.oldHint(profile?.email || '')}
              </p>
              <label className="profile-account-field-label" htmlFor="profile-account-old-code">
                {copy.codeLabel}
              </label>
              <input
                id="profile-account-old-code"
                className="profile-account-input"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              {error ? <p className="profile-account-error">{error}</p> : null}
              <button
                type="submit"
                className="profile-account-submit"
                disabled={busy || code.length !== 6}
              >
                {busy ? copy.checking : copy.confirm}
              </button>
            </form>
          ) : null}

          {step === 'new-email' ? (
            <form className="profile-account-form" onSubmit={submitNewEmail}>
              <p className="profile-account-hint">{copy.newHint}</p>
              <label className="profile-account-field-label" htmlFor="profile-account-new-email">
                {copy.newTitle}
              </label>
              <input
                id="profile-account-new-email"
                className="profile-account-input"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="example@gmail.com"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
              />
              {error ? <p className="profile-account-error">{error}</p> : null}
              <button type="submit" className="profile-account-submit" disabled={busy}>
                {busy ? copy.sending : copy.sendCode}
              </button>
            </form>
          ) : null}

          {step === 'new-code' ? (
            <form className="profile-account-form" onSubmit={submitNewCode}>
              <p className="profile-account-hint">
                {copy.newCodeHint(pendingEmail)}
              </p>
              <label className="profile-account-field-label" htmlFor="profile-account-new-code">
                {copy.codeLabel}
              </label>
              <input
                id="profile-account-new-code"
                className="profile-account-input"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              {error ? <p className="profile-account-error">{error}</p> : null}
              <button
                type="submit"
                className="profile-account-submit"
                disabled={busy || code.length !== 6}
              >
                {busy ? copy.updating : copy.update}
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </>
  );
};

export default ProfileAccountModal;
