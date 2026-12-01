import { describe, expect, it, vi } from 'vitest';
import { createSessionClient } from './client';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const auth = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;
const asFetch = (f: unknown) => f as typeof fetch;

describe('session client', () => {
  it('refreshes once for several failing requests, retries them and persists the new tokens', async () => {
    let refreshCalls = 0;
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        refreshCalls += 1;
        await new Promise<void>((r) => setTimeout(r, 10));
        return json(200, { accessToken: 'a2', refreshToken: 'r2' });
      }
      return auth(init) === 'Bearer a2' ? json(200, { ok: url }) : json(401, { error: { code: 'unauthorized', message: 'x' } });
    });
    const c = createSessionClient({ baseUrl: 'http://x', fetchImpl: asFetch(fetchImpl), realtime: false });
    const saved = vi.fn();
    c.onTokens(saved);
    c.signIn({ accessToken: 'a1', refreshToken: 'r1' });

    const results = await Promise.all([c.api.get('/one'), c.api.get('/two'), c.api.get('/three')]);

    expect(results).toHaveLength(3);
    expect(refreshCalls).toBe(1);
    expect(saved).toHaveBeenCalledWith({ accessToken: 'a2', refreshToken: 'r2' });
    expect(c.tokens()).toEqual({ accessToken: 'a2', refreshToken: 'r2' });
  });

  it('signs out when the server rejects the refresh token', async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith('/api/auth/refresh') ? json(401, { error: { code: 'unauthorized', message: 'reused' } }) : json(401, { error: { code: 'unauthorized', message: 'x' } })
    );
    const c = createSessionClient({ baseUrl: 'http://x', fetchImpl: asFetch(fetchImpl), realtime: false });
    const expired = vi.fn();
    c.onExpired(expired);
    c.signIn({ accessToken: 'a1', refreshToken: 'r1' });

    await expect(c.api.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledTimes(1);
    expect(c.tokens()).toBeNull();
  });

  it('sends requests to a new server address after setBaseUrl', async () => {
    const fetchImpl = vi.fn(async () => json(200, { ok: true }));
    const c = createSessionClient({ baseUrl: 'http://10.0.2.2:5000', fetchImpl: asFetch(fetchImpl), realtime: false });
    await c.api.get('/api/health');
    c.setBaseUrl('http://192.168.1.20:5000/');
    await c.api.get('/api/health');
    const urls = fetchImpl.mock.calls.map((call) => (call as unknown as [string])[0]);
    expect(urls).toEqual(['http://10.0.2.2:5000/api/health', 'http://192.168.1.20:5000/api/health']);
    expect(c.baseUrl()).toBe('http://192.168.1.20:5000');
  });

  it('keeps the session when the refresh fails only because the network is down', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.endsWith('/api/auth/refresh')) throw new TypeError('Network request failed');
      return json(401, { error: { code: 'unauthorized', message: 'x' } });
    });
    const c = createSessionClient({ baseUrl: 'http://x', fetchImpl: asFetch(fetchImpl), realtime: false });
    const expired = vi.fn();
    c.onExpired(expired);
    c.signIn({ accessToken: 'a1', refreshToken: 'r1' });

    await expect(c.api.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(expired).not.toHaveBeenCalled();
    expect(c.tokens()).toEqual({ accessToken: 'a1', refreshToken: 'r1' });
  });
});
