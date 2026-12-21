import React from 'react';
import './RouteLoadingFallback.css';

const Block = ({ className = '' }) => <span className={`route-skeleton-block ${className}`} aria-hidden="true" />;

function Shelf({ shape = 'poster', count = 5 }) {
  return <div className="route-skeleton-shelf">
    {Array.from({ length: count }, (_, index) => <div className="route-skeleton-item" key={index}>
      <Block className={`route-skeleton-${shape}`} />
      <Block className="route-skeleton-card-title" />
      <Block className="route-skeleton-card-meta" />
    </div>)}
  </div>;
}

function Detail() {
  return <>
    <div className="route-skeleton-detail">
      <Block className="route-skeleton-detail-media" />
      <div className="route-skeleton-detail-info">
        <Block className="route-skeleton-detail-title" />
        <Block className="route-skeleton-text-short" />
        <div className="route-skeleton-pills">{[0, 1, 2, 3].map((key) => <Block key={key} className="route-skeleton-pill" />)}</div>
        <Block className="route-skeleton-text" /><Block className="route-skeleton-text" /><Block className="route-skeleton-text-short" />
        <div className="route-skeleton-pills">{[0, 1, 2].map((key) => <Block key={key} className="route-skeleton-action" />)}</div>
      </div>
    </div>
    <Block className="route-skeleton-heading" /><Shelf shape="portrait" />
  </>;
}

function MusicHome() {
  return <>
    <div className="route-skeleton-music-banner">
      <Block className="route-skeleton-music-side" /><Block className="route-skeleton-music-center" /><Block className="route-skeleton-music-side" />
    </div>
    <Block className="route-skeleton-heading" /><Shelf shape="square" count={6} />
    <Block className="route-skeleton-heading" /><Shelf shape="square" count={6} />
  </>;
}

function Profile() {
  return <>
    <div className="route-skeleton-profile">
      <Block className="route-skeleton-avatar" />
      <div className="route-skeleton-profile-info"><Block className="route-skeleton-profile-name" /><Block className="route-skeleton-text" /><Block className="route-skeleton-text-short" /><Block className="route-skeleton-action" /></div>
    </div>
    <Block className="route-skeleton-heading" /><Shelf />
  </>;
}

function Watch() {
  return <div className="route-skeleton-watch">
    <Block className="route-skeleton-watch-video" />
    <div className="route-skeleton-watch-actions">{[0, 1, 2, 3].map((key) => <Block key={key} className="route-skeleton-watch-action" />)}</div>
  </div>;
}

function Chat() {
  return <div className="route-skeleton-chat">
    <div className="route-skeleton-chat-list">{[0, 1, 2, 3, 4].map((key) => <div className="route-skeleton-chat-person" key={key}><Block className="route-skeleton-chat-avatar" /><Block className="route-skeleton-chat-name" /></div>)}</div>
    <div className="route-skeleton-chat-conversation"><Block className="route-skeleton-chat-header" /><Block className="route-skeleton-chat-bubble" /><Block className="route-skeleton-chat-bubble route-skeleton-chat-bubble--right" /><Block className="route-skeleton-chat-input" /></div>
  </div>;
}

function Listing() {
  return <>
    <Block className="route-skeleton-heading" />
    <div className="route-skeleton-filters">{[0, 1, 2, 3].map((key) => <Block key={key} className="route-skeleton-filter" />)}</div>
    <div className="route-skeleton-grid">{Array.from({ length: 10 }, (_, index) => <Block key={index} className="route-skeleton-poster" />)}</div>
  </>;
}

export default function RouteLoadingFallback({ pathname = '' }) {
  let content;
  if (/^\/movie\/[^/]+\/?$/.test(pathname)) content = <Detail />;
  else if (pathname === '/music') content = <MusicHome />;
  else if (/^\/(actor|music\/artist|user)\//.test(pathname) || pathname === '/profile' || pathname.startsWith('/channel')) content = <Profile />;
  else if (/^\/(shorts|music\/shorts|triller|movie\/[^/]+\/trailer)/.test(pathname)) content = <Watch />;
  else if (/^\/(messages|chats|groups)\b/.test(pathname)) content = <Chat />;
  else if (/^\/music\/(?:album\/|\d+\/?$)/.test(pathname)) content = <><div className="route-skeleton-music-detail"><Block className="route-skeleton-album-cover" /><div className="route-skeleton-detail-info"><Block className="route-skeleton-detail-title" /><Block className="route-skeleton-text-short" /><Block className="route-skeleton-action" /></div></div><Block className="route-skeleton-heading" /><Shelf shape="square" count={6} /></>;
  else content = <Listing />;

  return <div className="route-loading-skeleton" role="status" aria-label="Sahifa ochilmoqda">{content}</div>;
}
