import React from 'react';

const CHUNK_ERROR = /ChunkLoadError|Loading (?:CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed/i;

class RouteLoadBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    if (!CHUNK_ERROR.test(String(error?.message || error))) return;
    try {
      const key = `route-chunk-reload:${this.props.pathname}`;
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
      window.location.reload();
    } catch {
      // The retry button remains available when session storage is disabled.
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert">
          Sahifani ochib bo‘lmadi.{' '}
          <button type="button" onClick={() => window.location.reload()}>Qayta urinish</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default RouteLoadBoundary;
