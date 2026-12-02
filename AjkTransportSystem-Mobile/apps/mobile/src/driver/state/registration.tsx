import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { DocKind } from '@/driver/logic/rules';
import type { Vehicle } from '@/driver/services';

/** What becoming a driver adds to the signed-in account. */
export interface RegistrationDraft {
  cnic: string;
  vehicle: Partial<Vehicle>;
  documents: Partial<Record<DocKind, string>>;
}

const EMPTY: RegistrationDraft = { cnic: '', vehicle: { category: 'car' }, documents: {} };

interface Value {
  draft: RegistrationDraft;
  patch: (p: Partial<RegistrationDraft>) => void;
  reset: () => void;
}

const Ctx = createContext<Value | null>(null);

/** Data collected across the three registration steps, kept in memory only. */
export function RegistrationProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<RegistrationDraft>(EMPTY);
  const value = useMemo(
    () => ({
      draft,
      patch: (p: Partial<RegistrationDraft>) => setDraft((d) => ({ ...d, ...p })),
      reset: () => setDraft(EMPTY),
    }),
    [draft]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRegistration() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRegistration outside RegistrationProvider');
  return v;
}
