import type { RequestHandler } from 'express';
import { unauthenticated } from '../middleware/require-session.js';
import { SESSION_COOKIE, sessionToken } from '../middleware/session-cookie.js';
import type { SessionService } from '../services/session.service.js';

export interface Credentials {
  username: string;
  password: string;
}

export const sessionController = (service: SessionService, production: boolean) => {
  const create: RequestHandler = async (_req, res) => {
    const { username, password } = (res.locals['input'] as { body: Credentials }).body;
    const session = await service.signIn(username, password);
    if (!session) {
      res.status(401).json({
        error: { code: 'invalid_credentials', message: 'Wrong username or password.' },
      });
      return;
    }
    res.cookie(SESSION_COOKIE, session.token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: production,
    });
    res.json({ username: session.username });
  };

  const get: RequestHandler = async (req, res) => {
    const token = sessionToken(req);
    const user = token ? await service.read(token) : undefined;
    if (!user) return unauthenticated(res);
    res.json(user);
  };

  return { create, get };
};

export type SessionController = ReturnType<typeof sessionController>;
