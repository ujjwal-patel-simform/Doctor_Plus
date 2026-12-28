import type { RequestHandler } from 'express';
import { may, type Action, type Area, type Rights } from '../services/rights.js';

/** Refuses a signed-in User without the right. Mount after requireSession. */
export const requireRight =
  (action: Action, area: Area): RequestHandler =>
  (_req, res, next) => {
    if (may(res.locals['user'] as { rights: Rights }, action, area)) return next();
    res
      .status(403)
      .json({ error: { code: 'forbidden', message: 'You are not allowed to do that.' } });
  };
