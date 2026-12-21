import React from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLinkedMovieCards } from './useLinkedMovieCards';

const Linked = ({ ids, catalog }) => {
  const movies = useLinkedMovieCards(ids, catalog);
  return <div>{movies.map((movie) => movie.title?.uz).join(', ')}</div>;
};

test('fetches only missing film cards and preserves the clip link order', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ data: [
      { id: 2, categoryName: 'film', title: { uz: 'Ikkinchi' } },
      { id: 3, categoryName: 'film', title: { uz: 'Uchinchi' } },
    ] }),
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <Linked ids={[1, 2, 3]} catalog={[{ id: 1, title: { uz: 'Birinchi' } }]} />
    </QueryClientProvider>
  );
  try {
    await screen.findByText('Birinchi, Ikkinchi, Uchinchi');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(String(global.fetch.mock.calls[0][0])).toContain('/movies?view=home&ids=2%2C3');
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});

test('keeps a linked film visible while the local catalog changes', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ data: [
      { id: 1, categoryName: 'film', title: { uz: 'Birinchi' } },
      { id: 2, categoryName: 'film', title: { uz: 'Ikkinchi' } },
    ] }),
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (catalog) => (
    <QueryClientProvider client={client}>
      <Linked ids={[1, 2]} catalog={catalog} />
    </QueryClientProvider>
  );
  const view = render(page([]));
  try {
    await screen.findByText('Birinchi, Ikkinchi');
    view.rerender(page([{ id: 2, title: { uz: 'Ikkinchi' } }]));
    expect(screen.getByText('Birinchi, Ikkinchi')).toBeTruthy();
  } finally {
    view.unmount();
    client.clear();
    global.fetch = originalFetch;
  }
});
