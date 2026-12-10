import { apiFetch, apiUrl, setAuthToken } from './apiConfig';

test('apiFetch adds the saved session token to API requests', async () => {
  const originalFetch = global.fetch;
  const request = jest.fn().mockResolvedValue({ ok: true });
  global.fetch = request;
  setAuthToken('a'.repeat(64));

  try {
    await apiFetch(apiUrl('users'), {
      headers: { 'Content-Type': 'application/json' },
    });
    const [, options] = request.mock.calls[0];
    expect(new Headers(options.headers).get('Authorization')).toBe(`Bearer ${'a'.repeat(64)}`);
    expect(new Headers(options.headers).get('Content-Type')).toBe('application/json');
  } finally {
    setAuthToken(null);
    global.fetch = originalFetch;
  }
});
