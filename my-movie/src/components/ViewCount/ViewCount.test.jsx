import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import ViewCount from './ViewCount';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, opts) => `${opts?.count ?? 0} views` }),
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ isLoggedIn: false }),
}));
jest.mock('../../api/apiBase', () => ({
  resolveApiBaseUrl: () => '/api',
}));

test('batches multiple ViewCount cards mounted in one frame into 1 POST /views/counts and caches results', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url, options) => {
    expect(url).toBe('/api/views/counts');
    expect(options?.method).toBe('POST');
    const body = JSON.parse(options.body);
    expect(body.items).toEqual([
      { id: '12-1', type: 'trailer' },
      { id: '12-2', type: 'trailer' },
      { id: '9', type: 'movieShorts' },
    ]);
    return {
      ok: true,
      json: async () => ({
        data: {
          counts: {
            'trailer:12-1': 15,
            'trailer:12-2': 8,
            'movieShorts:9': 42,
          },
        },
      }),
    };
  });

  try {
    const view = render(
      <div>
        <ViewCount itemId="12-1" type="trailer" variant="text" record={false} />
        <ViewCount itemId="12-2" type="trailer" variant="text" record={false} />
        <ViewCount itemId={9} type="movieShorts" variant="text" record={false} />
      </div>
    );

    await waitFor(() => {
      expect(screen.getByText('15 views')).toBeTruthy();
      expect(screen.getByText('8 views')).toBeTruthy();
      expect(screen.getByText('42 views')).toBeTruthy();
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);

    // Remounting cached card makes zero extra HTTP requests
    view.unmount();
    render(<ViewCount itemId="12-1" type="trailer" variant="text" record={false} />);
    expect(screen.getByText('15 views')).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  } finally {
    global.fetch = originalFetch;
  }
});
