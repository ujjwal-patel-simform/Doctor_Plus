import type { Request } from 'express';

export const SESSION_COOKIE = 'session';

export function sessionToken(req: Request): string | undefined {
  const prefix = `${SESSION_COOKIE}=`;
  const cookies = req.headers.cookie?.split(';').map((cookie) => cookie.trim()) ?? [];
  return cookies.find((cookie) => cookie.startsWith(prefix))?.slice(prefix.length);
}
