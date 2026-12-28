import express, { type Express } from 'express';
import { healthController } from './controllers/health.controller.js';
import { sessionController } from './controllers/session.controller.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { requireSession } from './middleware/require-session.js';
import { healthRepository } from './repositories/health.repository.js';
import type { Store } from './repositories/json-store.js';
import { sessionRepository } from './repositories/session.repository.js';
import { userRepository } from './repositories/user.repository.js';
import { healthRoutes } from './routes/health.routes.js';
import { sessionRoutes } from './routes/session.routes.js';
import { healthService } from './services/health.service.js';
import { sessionService } from './services/session.service.js';
import { userService } from './services/user.service.js';

export interface AppOptions {
  startingPassword: string | undefined;
  production: boolean;
  /** The current time. Sessions expire, and sign-in blocks end, by it. */
  now: () => Date;
}

export async function createApp(
  store: Store<'users' | 'sessions'>,
  { startingPassword, production, now }: AppOptions,
): Promise<Express> {
  if (!startingPassword) {
    throw new Error('Set the STARTING_PASSWORD environment variable. See the README.');
  }
  const users = userRepository(store);
  if (!production) await userService(users).createFirstUsers(startingPassword);
  const sessions = await sessionService(users, sessionRepository(store), now);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', healthRoutes(healthController(healthService(healthRepository(store)))));
  app.use('/api', sessionRoutes(sessionController(sessions, production)));
  // Everything below needs a session. Add new routes after this line.
  app.use('/api', requireSession(sessions));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
