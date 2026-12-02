import type { ApiErrorBody, HealthResponse } from '@azadmove/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** true for problems where trying again later can help */
  get retryable(): boolean {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

export interface ClientOptions {
  /** server address; a function lets the app change it at run time (Settings → Server) */
  baseUrl: string | (() => string);
  /** returns the current access token, if logged in */
  getToken?: () => string | null | Promise<string | null>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /**
   * Called once when a request comes back 401. Return true after getting a
   * new access token and the request is sent again (once); false = signed out.
   */
  onUnauthorized?: () => Promise<boolean>;
}

const isFormData = (b: unknown): b is FormData => typeof FormData !== 'undefined' && b instanceof FormData;

export interface RequestOptions {
  body?: unknown;
  /**
   * Set for requests that create something (ride request, booking). The
   * server returns the original result if the same key arrives twice, so a
   * retry on a weak network can't create a duplicate.
   */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export function createApiClient(options: ClientOptions) {
  const { getToken, timeoutMs = 15000 } = options;
  const base = () => (typeof options.baseUrl === 'function' ? options.baseUrl() : options.baseUrl).replace(/\/$/, '');
  const doFetch = options.fetchImpl ?? fetch;

  async function request<T>(method: string, path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    opts.signal?.addEventListener('abort', () => controller.abort());

    const form = isFormData(opts.body);
    const headers: Record<string, string> = { Accept: 'application/json' };
    // multipart: the runtime sets Content-Type with the boundary itself
    if (opts.body !== undefined && !form) headers['Content-Type'] = 'application/json';
    if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;
    const token = getToken ? await getToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;

    let res: Response;
    try {
      res = await doFetch(`${base()}${path}`, {
        method,
        headers,
        body: opts.body === undefined ? undefined : form ? (opts.body as FormData) : JSON.stringify(opts.body),
        signal: controller.signal,
      });
    } catch (err) {
      const aborted = (err as Error).name === 'AbortError';
      throw new ApiError(
        aborted ? 408 : 0,
        aborted ? 'timeout' : 'network',
        aborted ? 'Request timed out' : 'Network unavailable'
      );
    } finally {
      clearTimeout(timer);
    }

    if (res.status === 401 && token && !retried && options.onUnauthorized && (await options.onUnauthorized())) {
      return request<T>(method, path, opts, true);
    }

    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined; // e.g. an HTML error page from a proxy
    }

    if (!res.ok) {
      const body = data as Partial<ApiErrorBody> | undefined;
      throw new ApiError(
        res.status,
        body?.error?.code ?? 'http_error',
        body?.error?.message ?? `Request failed (${res.status})`,
        body?.error?.fields
      );
    }
    return data as T;
  }

  return {
    request: <T>(method: string, path: string, opts?: RequestOptions) => request<T>(method, path, opts),
    get: <T>(path: string, opts?: RequestOptions) => request<T>('GET', path, opts),
    post: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
      request<T>('POST', path, { ...opts, body }),
    patch: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
      request<T>('PATCH', path, { ...opts, body }),
    del: <T>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),
    /** multipart/form-data upload (driver documents) */
    postForm: <T>(path: string, form: FormData, opts?: RequestOptions) => request<T>('POST', path, { ...opts, body: form }),

    health: () => request<HealthResponse>('GET', '/api/health'),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
