import { Router } from 'express';
import { z } from 'zod';
import type { SessionController } from '../controllers/session.controller.js';
import { validate } from '../middleware/validate.js';

// Empty values are allowed: they are simply wrong, like any other wrong value.
const credentials = z.strictObject({
  username: z.string().max(200),
  password: z.string().max(1000),
});

export type Credentials = z.infer<typeof credentials>;

export function sessionRoutes(controller: SessionController): Router {
  const router = Router();
  router.post('/session', validate({ body: credentials }), controller.create);
  router.get('/session', controller.get);
  router.delete('/session', controller.remove);
  return router;
}
