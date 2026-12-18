import React, { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';

const MovieDetailRowsContext = createContext(null);

export function MovieDetailRows({ children }) {
  const [owners, setOwners] = useState(() => new Map());
  return (
    <MovieDetailRowsContext.Provider value={{ owners, setOwners }}>
      {children}
    </MovieDetailRowsContext.Provider>
  );
}

export function useMovieDetailExcludedIds(row) {
  const context = useContext(MovieDetailRowsContext);
  const owners = context?.owners;
  return useMemo(() => [...(owners ?? [])]
    .filter(([, owner]) => owner !== row)
    .map(([id]) => id), [owners, row]);
}

export function useMovieDetailRow(row, movies, limit = movies.length) {
  const context = useContext(MovieDetailRowsContext);
  const setOwners = context?.setOwners;
  const uniqueMovies = useMemo(() => {
    const seen = new Set();
    return movies.filter(({ id }) => {
      const key = String(id);
      if (id == null || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [movies]);

  useLayoutEffect(() => {
    if (!setOwners) return;
    setOwners((previous) => {
      const next = new Map(previous);
      const ids = uniqueMovies.map(({ id }) => String(id));
      const candidates = new Set(ids);
      for (const [id, owner] of previous) {
        if (owner === row && !candidates.has(id)) next.delete(id);
      }
      let count = [...next.values()].filter((owner) => owner === row).length;
      for (const id of ids) {
        if (count >= limit) break;
        if (next.has(id)) continue;
        next.set(id, row);
        count += 1;
      }
      const unchanged = next.size === previous.size &&
        [...next].every(([id, owner]) => previous.get(id) === owner);
      return unchanged ? previous : next;
    });
  }, [row, uniqueMovies, limit, setOwners, context?.owners]);

  return context
    ? uniqueMovies.filter(({ id }) => context.owners.get(String(id)) === row).slice(0, limit)
    : uniqueMovies.slice(0, limit);
}
