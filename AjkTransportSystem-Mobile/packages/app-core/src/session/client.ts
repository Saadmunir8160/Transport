import { createApiClient } from '@azadmove/api-client';
import {
  HttpTransportType,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from '@microsoft/signalr';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export type RealtimeStatus = 'offline' | 'connecting' | 'online';

/**
 * Messages the app sends to the server, mapped to the hub's methods. Every
 * other direction (server → app) keeps the event names the screens listen to
 * (ride:update, ride:request, trip:location, ...).
 */
const OUTGOING: Record<string, (d: Record<string, unknown>) => [string, ...unknown[]]> = {
  'driver:location': (d) => ['DriverLocation', d.lat, d.lng, d.heading ?? null, d.accuracy ?? null],
};

/**
 * One signed-in connection to the AJK Transport API, shared by every screen:
 *
 *  - REST client that adds the access token and, on a 401, swaps the refresh
 *    token for a new pair once (one refresh at a time, even when several
 *    requests fail together) and repeats the request.
 *  - When the refresh token is rejected (expired, revoked, account blocked)
 *    the app is told to sign out - it never keeps using a dead session.
 *  - One SignalR connection (/hubs/rides under the base URL) that sends the
 *    current access token and reconnects with a fresh one after a refresh.
 *
 * Tokens are kept in memory here; the app persists them in the Android
 * Keystore through `onTokens` (expo-secure-store).
 */
export function createSessionClient(opts: { baseUrl: string; timeoutMs?: number; fetchImpl?: typeof fetch; realtime?: boolean }) {
  let tokens: Tokens | null = null;
  let persist: ((t: Tokens) => void) | null = null;
  let expired: (() => void) | null = null;
  let refreshing: Promise<boolean> | null = null;
  // the server address can change at run time (sign-in screen → Server)
  let baseUrl = opts.baseUrl.replace(/\/$/, '');
  const getBase = () => baseUrl;

  const plain = createApiClient({ baseUrl: getBase, timeoutMs: opts.timeoutMs, fetchImpl: opts.fetchImpl });

  function refresh(): Promise<boolean> {
    refreshing ??= (async () => {
      const rt = tokens?.refreshToken;
      if (!rt) return false;
      try {
        const next = await plain.post<Tokens>('/api/auth/refresh', { refreshToken: rt });
        tokens = next;
        persist?.(next);
        restart(); // connect again with the new token
        return true;
      } catch (e) {
        // only a definite "no" signs out; a network error keeps the session for later
        const status = (e as { status?: number }).status;
        if (status === 401 || status === 403) {
          tokens = null;
          disconnect();
          expired?.();
        }
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  const api = createApiClient({
    baseUrl: getBase,
    timeoutMs: opts.timeoutMs,
    fetchImpl: opts.fetchImpl,
    getToken: () => tokens?.accessToken ?? null,
    onUnauthorized: refresh,
  });

  // ------------------------------------------------------------ realtime
  let hub: HubConnection | null = null;
  let status: RealtimeStatus = 'offline';
  let retry: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  // listeners outlive connections: they are attached to every new one
  const handlers = new Map<string, Set<(d: unknown) => void>>();
  const statusListeners = new Set<(s: RealtimeStatus) => void>();
  const setStatus = (s: RealtimeStatus) => {
    status = s;
    statusListeners.forEach((fn) => fn(s));
  };

  function scheduleRetry() {
    if (retry || !tokens) return;
    const delay = Math.min(10_000, 1000 * 2 ** Math.min(attempt, 4));
    attempt++;
    retry = setTimeout(() => {
      retry = null;
      void start();
    }, delay);
  }

  async function start() {
    if (!hub || hub.state !== HubConnectionState.Disconnected) return;
    setStatus('connecting');
    try {
      await hub.start();
      attempt = 0;
      setStatus('online');
    } catch (err) {
      setStatus('connecting');
      // access tokens live 30 minutes: get a new one, then try again
      if (/401|unauthori/i.test(String((err as Error)?.message ?? err))) await refresh();
      scheduleRetry();
    }
  }

  function connect() {
    if (hub || !tokens || opts.realtime === false) return;
    hub = new HubConnectionBuilder()
      .withUrl(`${baseUrl}/hubs/rides`, {
        // a function, so every (re)connection uses the newest token
        accessTokenFactory: () => tokens?.accessToken ?? '',
        transport: HttpTransportType.WebSockets | HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: (ctx) => Math.min(10_000, 1000 * 2 ** Math.min(ctx.previousRetryCount, 4)) })
      .configureLogging(LogLevel.None)
      .build();
    for (const [event, set] of handlers) for (const fn of set) hub.on(event, fn);
    hub.onreconnecting(() => setStatus('connecting'));
    hub.onreconnected(() => setStatus('online'));
    // automatic reconnect gave up (or the server closed it): keep trying while signed in
    hub.onclose(() => {
      setStatus(tokens ? 'connecting' : 'offline');
      scheduleRetry();
    });
    void start();
  }

  function disconnect() {
    if (retry) clearTimeout(retry);
    retry = null;
    attempt = 0;
    const h = hub;
    hub = null;
    if (h) void h.stop().catch(() => {});
    setStatus('offline');
  }

  /** connect again (new token or new server address) */
  function restart() {
    if (!hub) return;
    disconnect();
    connect();
  }

  return {
    api,
    /** current server address */
    baseUrl: getBase,
    /** switch to another server address; an open connection reconnects to it */
    setBaseUrl(url: string) {
      const next = url.trim().replace(/\/$/, '');
      if (!next || next === baseUrl) return;
      baseUrl = next;
      restart();
    },
    /** start using a session (after sign-in, or loaded from the Keystore) */
    signIn(t: Tokens) {
      tokens = t;
      connect();
    },
    /** forget the session locally and close the connection */
    signOut() {
      tokens = null;
      disconnect();
    },
    tokens: () => tokens,
    onTokens(fn: (t: Tokens) => void) {
      persist = fn;
    },
    onExpired(fn: () => void) {
      expired = fn;
    },
    refresh,

    /** subscribe to a server event; returns an unsubscribe function */
    on<T>(event: string, fn: (data: T) => void): () => void {
      const h = fn as (d: unknown) => void;
      const set = handlers.get(event) ?? new Set();
      set.add(h);
      handlers.set(event, set);
      hub?.on(event, h);
      connect();
      return () => {
        set.delete(h);
        hub?.off(event, h);
      };
    },
    /** send a message if connected; returns false when offline */
    emit(event: string, data: unknown): boolean {
      if (hub?.state !== HubConnectionState.Connected) return false;
      const map = OUTGOING[event];
      if (!map) return false;
      const [method, ...args] = map((data ?? {}) as Record<string, unknown>);
      hub.send(method, ...args).catch(() => {});
      return true;
    },
    realtime: () => status,
    onRealtime(fn: (s: RealtimeStatus) => void): () => void {
      statusListeners.add(fn);
      fn(status);
      return () => {
        statusListeners.delete(fn);
      };
    },
  };
}

export type SessionClient = ReturnType<typeof createSessionClient>;
