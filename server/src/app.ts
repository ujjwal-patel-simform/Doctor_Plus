import express, { type Express } from 'express';
import { healthController } from './controllers/health.controller.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { healthRepository } from './repositories/health.repository.js';
import type { Store } from './repositories/json-store.js';
import { healthRoutes } from './routes/health.routes.js';
import { healthService } from './services/health.service.js';

export function createApp(store: Pick<Store<string>, 'check'>): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', healthRoutes(healthController(healthService(healthRepository(store)))));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
