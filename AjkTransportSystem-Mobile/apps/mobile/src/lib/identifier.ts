import { pkMobile } from '@azadmove/shared';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const isEmail = (v: string) => EMAIL.test(v.trim());

/**
 * What a person typed into "Email or mobile number": an email address
 * (lower-cased) or a Pakistani mobile number in +92 form; null when it is
 * neither. The server accepts both for sign-in and password reset.
 */
export function parseIdentifier(raw: string): { kind: 'email' | 'phone'; value: string } | null {
  const v = raw.trim();
  if (v.includes('@')) return isEmail(v) ? { kind: 'email', value: v.toLowerCase() } : null;
  const p = pkMobile.safeParse(v);
  return p.success ? { kind: 'phone', value: p.data } : null;
}
