import type { Request, RequestHandler, Response } from 'express';
import type { SessionService } from '../services/session.service.js';
import { sessionToken } from './session-cookie.js';

export function unauthenticated(res: Response): void {
  res.status(401).json({ error: { code: 'unauthenticated', message: 'Sign in to continue.' } });
}

/** The User whose session cookie came with the request, if any. */
export async function currentUser(service: SessionService, req: Request) {
  const token = sessionToken(req);
  return token ? service.read(token) : undefined;
}

/** Refuses requests without a session. Routes mounted after this are protected. */
export const requireSession =
  (service: SessionService): RequestHandler =>
  async (req, res, next) => {
    const user = await currentUser(service, req);
    if (!user) return unauthenticated(res);
    res.locals['user'] = user;
    next();
  };
