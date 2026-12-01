import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { RouteOptimize } from '@azadmove/shared';
import type { Stop } from '@/services';

interface DraftValue {
  pickup: Stop | null;
  dropoff: Stop | null;
  optimize: RouteOptimize;
  setPickup: (s: Stop | null) => void;
  setDropoff: (s: Stop | null) => void;
  setOptimize: (o: RouteOptimize) => void;
  reset: () => void;
}

const Ctx = createContext<DraftValue | null>(null);

/** The ride being put together on the home → search → quote screens. */
export function DraftProvider({ children }: { children: ReactNode }) {
  const [pickup, setPickup] = useState<Stop | null>(null);
  const [dropoff, setDropoff] = useState<Stop | null>(null);
  const [optimize, setOptimize] = useState<RouteOptimize>('time');

  const value = useMemo(
    () => ({
      pickup,
      dropoff,
      optimize,
      setPickup,
      setDropoff,
      setOptimize,
      reset: () => {
        setDropoff(null);
        setOptimize('time');
      },
    }),
    [pickup, dropoff, optimize]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDraft() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDraft outside DraftProvider');
  return v;
}
