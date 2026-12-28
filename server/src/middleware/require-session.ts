import type { RequestHandler, Response } from 'express';
import type { SessionService } from '../services/session.service.js';
import { sessionToken } from './session-cookie.js';

export function unauthenticated(res: Response): void {
  res.status(401).json({ error: { code: 'unauthenticated', message: 'Sign in to continue.' } });
}

/** Refuses requests without a session. Routes mounted after this are protected. */
export const requireSession =
  (service: SessionService): RequestHandler =>
  async (req, res, next) => {
    const token = sessionToken(req);
    const user = token ? await service.read(token) : undefined;
    if (!user) return unauthenticated(res);
    res.locals['user'] = user;
    next();
  };
