import { Router } from 'express';
import type { RoleController } from '../controllers/role.controller.js';

export function roleRoutes(controller: RoleController): Router {
  const router = Router();
  router.get('/', controller.list);
  return router;
}
