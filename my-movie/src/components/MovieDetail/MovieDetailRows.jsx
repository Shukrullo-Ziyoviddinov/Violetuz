import React, { createContext, useContext, useLayoutEffect, useState } from 'react';

const MovieDetailRowsContext = createContext(null);

export function MovieDetailRows({ children }) {
  const [owners, setOwners] = useState(() => new Map());
  return (
    <MovieDetailRowsContext.Provider value={{ owners, setOwners }}>
      {children}
    </MovieDetailRowsContext.Provider>
  );
}

export function useMovieDetailRow(row, movies, limit = movies.length) {
  const context = useContext(MovieDetailRowsContext);
  const setOwners = context?.setOwners;

  useLayoutEffect(() => {
    if (!setOwners) return;
    setOwners((previous) => {
      const next = new Map(previous);
      const ids = movies.map(({ id }) => String(id));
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
  }, [row, movies, limit, setOwners, context?.owners]);

  return context
    ? movies.filter(({ id }) => context.owners.get(String(id)) === row).slice(0, limit)
    : movies.slice(0, limit);
}
