import { Router } from 'express';
import { z } from 'zod';
import type { RoleController } from '../controllers/role.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';
import { ACTIONS, MODULES } from '../services/rights.js';

const NO_NAME = 'Enter a Role name.';
const roleName = z.strictObject({
  name: z.string({ error: NO_NAME }).trim().min(1, NO_NAME).max(50, 'Use 50 characters or fewer.'),
});
const roleParams = z.strictObject({ roleId: z.string().max(100) });

export interface NameInput {
  body: z.infer<typeof roleName>;
}

export interface RoleInput {
  params: z.infer<typeof roleParams>;
}

export type RenameInput = NameInput & RoleInput;

const rightsParams = z.strictObject({ roleId: z.string().max(100), module: z.enum(MODULES) });
const rightsBody = z.strictObject({ actions: z.array(z.enum(ACTIONS)).max(ACTIONS.length) });

export interface RightsInput {
  params: z.infer<typeof rightsParams>;
  body: z.infer<typeof rightsBody>;
}

export function roleRoutes(controller: RoleController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.post('/', requireRight('add', 'roles'), validate({ body: roleName }), controller.add);
  router.patch(
    '/:roleId',
    requireRight('edit', 'roles'),
    validate({ params: roleParams, body: roleName }),
    controller.rename,
  );
  router.delete(
    '/:roleId',
    requireRight('delete', 'roles'),
    validate({ params: roleParams }),
    controller.remove,
  );
  router.post(
    '/:roleId/restore',
    requireRight('edit', 'roles'),
    validate({ params: roleParams }),
    controller.restore,
  );
  router.put(
    '/:roleId/rights/:module',
    requireRight('edit', 'roles'),
    validate({ params: rightsParams, body: rightsBody }),
    controller.setRights,
  );
  return router;
}
