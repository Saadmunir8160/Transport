import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './index';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('api client', () => {
  it('sends token and idempotency key', async () => {
    const fetchImpl = vi.fn(async () => json(201, { ok: true }));
    const api = createApiClient({ baseUrl: 'http://x/', getToken: () => 'abc', fetchImpl });

    await api.post('/api/rides', { a: 1 }, { idempotencyKey: 'key-1' });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(url).toBe('http://x/api/rides');
    expect(headers.Authorization).toBe('Bearer abc');
    expect(headers['Idempotency-Key']).toBe('key-1');
  });

  it('turns error bodies into ApiError', async () => {
    const fetchImpl = vi.fn(async () =>
      json(409, { error: { code: 'ride_taken', message: 'Already accepted' } })
    );
    const api = createApiClient({ baseUrl: 'http://x', fetchImpl });

    const err = await api.get('/y').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('ride_taken');
    expect((err as ApiError).retryable).toBe(false);
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    let token = 'old';
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) =>
      (init.headers as Record<string, string>).Authorization === 'Bearer new' ? json(200, { ok: 1 }) : json(401, { error: { code: 'unauthorized', message: 'x' } })
    );
    const onUnauthorized = vi.fn(async () => {
      token = 'new';
      return true;
    });
    const api = createApiClient({ baseUrl: 'http://x', getToken: () => token, fetchImpl: fetchImpl as unknown as typeof fetch, onUnauthorized });

    await expect(api.get('/me')).resolves.toEqual({ ok: 1 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not loop when the refresh fails or the retry is still 401', async () => {
    const fetchImpl = vi.fn(async () => json(401, { error: { code: 'unauthorized', message: 'x' } }));
    const api = createApiClient({ baseUrl: 'http://x', getToken: () => 't', fetchImpl, onUnauthorized: async () => true });

    const err = (await api.get('/me').catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(401);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('sends FormData as multipart without a JSON content type', async () => {
    const fetchImpl = vi.fn(async () => json(202, { verificationId: 'v' }));
    const api = createApiClient({ baseUrl: 'http://x', fetchImpl });
    const form = new FormData();
    form.append('name', 'Ali');

    await api.postForm('/up', form);
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.body).toBe(form);
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  it('reports network failure as retryable', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const api = createApiClient({ baseUrl: 'http://x', fetchImpl });

    const err = (await api.get('/y').catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('network');
    expect(err.retryable).toBe(true);
  });
});
