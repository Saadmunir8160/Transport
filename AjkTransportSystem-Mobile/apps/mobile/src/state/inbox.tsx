import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Bilingual } from '@azadmove/shared';
import { api, client } from '@/lib/api';
import { useSession } from './session';

export interface InboxItem {
  id: string;
  type: string;
  title: Bilingual;
  body: Bilingual;
  data: { tripId?: string } | null;
  read: boolean;
  createdAt: number | null;
}

interface InboxValue {
  items: InboxItem[] | null;
  unread: number;
  failed: boolean;
  reload: () => void;
  markAllRead: () => Promise<void>;
}

const Ctx = createContext<InboxValue | null>(null);

/**
 * The passenger's notifications from the server (GET /api/me/notifications).
 * New ones arrive over the socket ("notification") and bump the badge at once.
 * The preview mode has no server, so its inbox stays empty.
 */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const signedIn = !!session;
  const [state, setState] = useState<{ items: InboxItem[] | null; unread: number; failed: boolean }>({ items: null, unread: 0, failed: false });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    api
      .get<{ unread: number; items: InboxItem[] }>('/api/me/notifications')
      .then((r) => alive && setState({ items: r.items, unread: r.unread, failed: false }))
      .catch(() => alive && setState((s) => ({ ...s, failed: true })));
    return () => {
      alive = false;
    };
  }, [signedIn, tick]);

  useEffect(() => {
    if (!signedIn) return;
    return client.on('notification', () => setTick((t) => t + 1));
  }, [signedIn]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const markAllRead = useCallback(async () => {
    if (!signedIn) return;
    await api.post('/api/me/notifications/read').catch(() => {});
    setState((s) => ({ ...s, unread: 0, items: s.items?.map((i) => ({ ...i, read: true })) ?? null }));
  }, [signedIn]);

  const value = useMemo<InboxValue>(
    () => ({ items: signedIn ? state.items : [], unread: signedIn ? state.unread : 0, failed: signedIn && state.failed, reload, markAllRead }),
    [signedIn, state, reload, markAllRead]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInbox() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useInbox outside InboxProvider');
  return v;
}
