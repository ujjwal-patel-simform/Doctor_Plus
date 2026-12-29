import type { RequestHandler, Response } from 'express';
import { may, type Action, type Area, type Rights } from '../services/rights.js';

export function forbidden(res: Response): void {
  res.status(403).json({ error: { code: 'forbidden', message: 'You are not allowed to do that.' } });
}

/** Refuses a signed-in User without the right. Mount after requireSession. */
export const requireRight =
  (action: Action, area: Area): RequestHandler =>
  (_req, res, next) => {
    if (may(res.locals['user'] as { rights: Rights }, action, area)) return next();
    forbidden(res);
  };
