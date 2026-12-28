import type { RequestHandler } from 'express';
import type { RightsInput } from '../routes/role.routes.js';
import type { RoleService } from '../services/role.service.js';

const REFUSALS = {
  admin_rights_fixed: 'Admin’s rights cannot be changed.',
  prescriptions_doctor_only: 'Only a Doctor can write prescriptions.',
};

export const roleController = (service: RoleService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json({ roles: await service.list() });
  };

  const setRights: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as RightsInput;
    const role = await service.setRights(params.roleId, params.module, body.actions);
    if (!role) {
      res.status(404).json({ error: { code: 'not_found', message: 'That Role was not found.' } });
      return;
    }
    if (typeof role === 'string') {
      res.status(409).json({ error: { code: role, message: REFUSALS[role] } });
      return;
    }
    res.json(role);
  };

  return { list, setRights };
};

export type RoleController = ReturnType<typeof roleController>;
