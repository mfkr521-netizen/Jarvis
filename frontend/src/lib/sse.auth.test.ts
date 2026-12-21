import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    key: () => null,
    get length() { return 0; },
  };
});

afterEach(() => {
  (globalThis as unknown as { localStorage?: Storage }).localStorage = undefined;
});

describe('streamChat authentication errors', () => {
  it('explains where to configure the server API key', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ detail: 'Missing Authorization header' }), {
        status: 401,
      }),
    );
    const { streamChat } = await import('./sse');
    const stream = streamChat({
      model: 'gemini-2.5-flash',
      messages: [{ role: 'user', content: 'hello' }],
      stream: true,
    });

    await expect(stream.next()).rejects.toThrow(
      'Settings → Connection → API key',
    );
  });
});
