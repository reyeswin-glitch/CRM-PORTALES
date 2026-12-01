export const AUTHORIZED_LOGIN_EMAILS = [
  'reyes.win@gmail.com',
  'rodoqui3418@gmail.com',
  'nandob434@gmail.com',
  'jorgerubio1881@gmail.com',
] as const;

export function normalizeEmail(email: string | null | undefined): string {
  return (email || '').trim().toLowerCase();
}

export function isAuthorizedLoginEmail(email: string | null | undefined): boolean {
  const normalized = normalizeEmail(email);
  return (AUTHORIZED_LOGIN_EMAILS as readonly string[]).includes(normalized);
}
