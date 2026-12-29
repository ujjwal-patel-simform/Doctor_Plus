import type { RequestHandler } from 'express';
import type { Credentials } from '../routes/session.routes.js';
import { currentUser, unauthenticated } from '../middleware/require-session.js';
import { SESSION_COOKIE, sessionToken } from '../middleware/session-cookie.js';
import type { SessionService } from '../services/session.service.js';

export const sessionController = (service: SessionService, production: boolean) => {
  const cookie = { httpOnly: true, sameSite: 'strict', secure: production } as const;

  const create: RequestHandler = async (_req, res) => {
    const { username, password } = (res.locals['input'] as { body: Credentials }).body;
    const session = await service.signIn(username, password);
    if (session === 'blocked') {
      res.status(429).json({
        error: {
          code: 'too_many_attempts',
          message: 'Too many attempts. Try again in 15 minutes.',
        },
      });
      return;
    }
    if (session === 'disabled') {
      res.status(403).json({
        error: { code: 'login_disabled', message: 'This login is disabled. Ask the admin.' },
      });
      return;
    }
    if (!session) {
      res.status(401).json({
        error: { code: 'invalid_credentials', message: 'Wrong username or password.' },
      });
      return;
    }
    res.cookie(SESSION_COOKIE, session.token, cookie);
    res.json(session.user);
  };

  const get: RequestHandler = async (req, res) => {
    const user = await currentUser(service, req);
    if (!user) return unauthenticated(res);
    res.json(user);
  };

  const remove: RequestHandler = async (req, res) => {
    const token = sessionToken(req);
    if (token) await service.signOut(token);
    res.clearCookie(SESSION_COOKIE, cookie).status(204).end();
  };

  return { create, get, remove };
};

export type SessionController = ReturnType<typeof sessionController>;
