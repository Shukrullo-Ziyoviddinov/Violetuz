import UserAvatar from '../UserAvatar/UserAvatar';
import './UserSearchResults.css';

const initialOf = (name, username) => {
  const source = String(name || username || '').trim();
  return source ? source.charAt(0).toUpperCase() : '';
};

const UserSearchResults = ({
  users = [],
  selectedIds = [],
  onToggle,
  emptyLabel = '',
  loading = false,
  loadingLabel = 'Qidirilmoqda',
}) => {
  if (loading) {
    return (
      <div className="user-search-loading" role="status">
        <span className="user-search-spinner" aria-hidden="true" />
        <span className="user-search-loading-text">{loadingLabel}</span>
      </div>
    );
  }

  if (!users.length) {
    if (!emptyLabel) return null;
    return (
      <div className="user-search-empty" role="status">
        <i className="fa-solid fa-user-slash" aria-hidden="true" />
        <span>{emptyLabel}</span>
      </div>
    );
  }

  return (
    <div className="user-search-results" onTouchStart={(event) => event.stopPropagation()}>
      {users.map((user) => {
        const id = String(user.id);
        const on = selectedIds.includes(id);
        const name = String(user.name || '').trim() || String(user.username || '').trim();
        const username = String(user.username || '').trim().replace(/^@+/, '');
        return (
          <button
            key={id}
            type="button"
            className={`user-search-row${on ? ' is-picked' : ''}`}
            onClick={() => onToggle?.(id)}
          >
            <span className="user-search-avatar">
              <UserAvatar
                src={user.avatar}
                className="user-search-avatar-img"
                fallback={<span>{initialOf(name, username)}</span>}
              />
            </span>
            <span className="user-search-copy">
              <span className="user-search-name">{name}</span>
              {username ? <span className="user-search-username">@{username}</span> : null}
            </span>
            <span className={`user-search-box${on ? ' is-on' : ''}`} aria-hidden="true">
              {on ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5 9.2 17 19 7" />
                </svg>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default UserSearchResults;
