import { Router } from 'express';
import { z } from 'zod';
import type { RoleController } from '../controllers/role.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';
import { ACTIONS, MODULES } from '../services/rights.js';

const rightsParams = z.strictObject({ roleId: z.string().max(100), module: z.enum(MODULES) });
const rightsBody = z.strictObject({ actions: z.array(z.enum(ACTIONS)).max(ACTIONS.length) });

export interface RightsInput {
  params: z.infer<typeof rightsParams>;
  body: z.infer<typeof rightsBody>;
}

export function roleRoutes(controller: RoleController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.put(
    '/:roleId/rights/:module',
    requireRight('edit', 'roles'),
    validate({ params: rightsParams, body: rightsBody }),
    controller.setRights,
  );
  return router;
}
