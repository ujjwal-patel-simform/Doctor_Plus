import express, { type Express } from 'express';
import { diseaseController } from './controllers/disease.controller.js';
import { healthController } from './controllers/health.controller.js';
import { medicineController } from './controllers/medicine.controller.js';
import { roleController } from './controllers/role.controller.js';
import { sessionController } from './controllers/session.controller.js';
import { userController } from './controllers/user.controller.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import { requireRight } from './middleware/require-right.js';
import { requireSession } from './middleware/require-session.js';
import { diseaseRepository } from './repositories/disease.repository.js';
import { healthRepository } from './repositories/health.repository.js';
import type { Store } from './repositories/json-store.js';
import { logoRepository } from './repositories/logo.repository.js';
import { medicineRepository } from './repositories/medicine.repository.js';
import { roleRepository } from './repositories/role.repository.js';
import { sessionRepository } from './repositories/session.repository.js';
import { userRepository } from './repositories/user.repository.js';
import { diseaseRoutes } from './routes/disease.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { medicineRoutes } from './routes/medicine.routes.js';
import { roleRoutes } from './routes/role.routes.js';
import { sessionRoutes } from './routes/session.routes.js';
import { userRoutes } from './routes/user.routes.js';
import { diseaseService } from './services/disease.service.js';
import { healthService } from './services/health.service.js';
import { medicineService } from './services/medicine.service.js';
import { roleService } from './services/role.service.js';
import { sessionService } from './services/session.service.js';
import { userService } from './services/user.service.js';

export interface AppOptions {
  startingPassword: string | undefined;
  production: boolean;
  /** The current time. Sessions expire, and sign-in blocks end, by it. */
  now: () => Date;
}

export async function createApp(
  store: Store<
    'users' | 'sessions' | 'roles' | 'diseases' | 'medicineCategories' | 'medicines'
  >,
  { startingPassword, production, now }: AppOptions,
): Promise<Express> {
  if (!startingPassword) {
    throw new Error('Set the STARTING_PASSWORD environment variable. See the README.');
  }
  const users = userRepository(store);
  const roles = roleRepository(store);
  const rolesService = roleService(roles);
  await rolesService.createBuiltInRoles();
  const usersService = userService(users, roles, logoRepository(store), startingPassword, now);
  if (!production) await usersService.createFirstUsers();
  const sessions = await sessionService(users, roles, sessionRepository(store), now);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', healthRoutes(healthController(healthService(healthRepository(store)))));
  app.use('/api', sessionRoutes(sessionController(sessions, production)));
  // Everything below needs a session. Add new routes after this line.
  app.use('/api', requireSession(sessions));
  app.use('/api/roles', requireRight('view', 'roles'), roleRoutes(roleController(rolesService)));
  app.use('/api/users', requireRight('view', 'users'), userRoutes(userController(usersService)));
  app.use(
    '/api/diseases',
    requireRight('view', 'disease-master'),
    diseaseRoutes(diseaseController(diseaseService(diseaseRepository(store)))),
  );
  app.use(
    '/api/medicines',
    requireRight('view', 'medicine-master'),
    medicineRoutes(medicineController(medicineService(medicineRepository(store)))),
  );
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
