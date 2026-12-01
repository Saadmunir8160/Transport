import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { client, serverReady } from '@/lib/api';
import { KEYS, secure } from '@/lib/storage';
import { authService, type Mode, type Session, type User } from '@/services';
import type { DriverProfile } from '@/driver/services';

interface SessionValue {
  session: Session | null;
  loaded: boolean;
  setSession: (s: Session) => Promise<void>;
  updateUser: (patch: Partial<Pick<User, 'name' | 'language'>>) => Promise<void>;
  /** keeps the driver profile in step with the server (verification status, language) */
  setDriverProfile: (p: DriverProfile) => Promise<void>;
  /** re-reads the account (modes, driver profile) from the server */
  reload: () => Promise<void>;
  /** passenger ⇄ driver with a fresh session from the server */
  switchMode: (mode: Mode) => Promise<Session>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

/** sessions saved by older builds had no modes: they were passenger sessions */
function upgrade(s: Session): Session {
  return { ...s, mode: s.mode ?? 'passenger', modes: s.modes ?? ['passenger'], driver: s.driver ?? null };
}

/**
 * The signed-in account and tokens, kept in the Android Keystore
 * (expo-secure-store). One account has two modes, passenger and driver; the
 * session is signed in to one of them and the server enforces it. The shared
 * client refreshes the access token by itself; every new pair is saved here,
 * and a rejected refresh token (expired, reused, account blocked) signs out.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setState] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const current = useRef<Session | null>(null);

  const store = useCallback(async (s: Session | null) => {
    current.current = s;
    setState(s);
    if (s) await secure.set(KEYS.session, JSON.stringify(s));
    else await secure.remove(KEYS.session);
  }, []);

  useEffect(() => {
    client.onTokens((t) => {
      const s = current.current;
      if (s) void store({ ...s, token: t.accessToken, refreshToken: t.refreshToken });
    });
    client.onExpired(() => void store(null));
    // the saved server address must be in place before the socket connects
    serverReady
      .then(() => secure.get(KEYS.session))
      .then((raw) => {
        const s = raw ? upgrade(JSON.parse(raw) as Session) : null;
        // a saved session without a refresh token (older builds) cannot be renewed
        const usable = s && s.refreshToken ? s : null;
        current.current = usable;
        setState(usable);
        if (usable) client.signIn({ accessToken: usable.token, refreshToken: usable.refreshToken });
      })
      .catch(() => setState(null))
      .finally(() => setLoaded(true));
  }, [store]);

  const setSession = useCallback(
    async (s: Session) => {
      // a new access token (other mode) needs a new socket handshake: signIn reconnects
      client.signIn({ accessToken: s.token, refreshToken: s.refreshToken });
      await store(s);
    },
    [store]
  );

  const updateUser = useCallback(
    async (patch: Partial<Pick<User, 'name' | 'language'>>) => {
      const s = current.current;
      if (!s) return;
      const user = await authService.updateProfile(s, patch);
      await store({ ...(current.current ?? s), user });
    },
    [store]
  );

  const setDriverProfile = useCallback(
    async (driver: DriverProfile) => {
      const s = current.current;
      if (s) await store({ ...s, driver });
    },
    [store]
  );

  const reload = useCallback(async () => {
    const s = current.current;
    if (!s) return;
    const fresh = await authService.refresh(s);
    const now = current.current ?? s;
    await store({ ...now, user: fresh.user, modes: fresh.modes, driver: fresh.driver });
  }, [store]);

  const switchMode = useCallback(
    async (mode: Mode) => {
      const s = current.current;
      if (!s) throw new Error('not signed in');
      const next = await authService.switchMode(s, mode);
      await setSession(next);
      return next;
    },
    [setSession]
  );

  const signOut = useCallback(async () => {
    const s = current.current;
    if (s) await authService.signOut(s).catch(() => {});
    client.signOut();
    await store(null);
  }, [store]);

  const value = useMemo(
    () => ({ session, loaded, setSession, updateUser, setDriverProfile, reload, switchMode, signOut }),
    [session, loaded, setSession, updateUser, setDriverProfile, reload, switchMode, signOut]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
