import type { RequestHandler, Response } from 'express';
import type { NameInput, RenameInput, RightsInput, RoleInput } from '../routes/role.routes.js';
import type { RoleService } from '../services/role.service.js';

const REFUSALS = {
  admin_cannot_be_deleted: 'Admin cannot be deleted.',
  admin_name_fixed: 'Admin cannot be renamed.',
  admin_rights_fixed: 'Admin’s rights cannot be changed.',
  name_taken: 'That name is already used by a Role.',
  prescriptions_doctor_only: 'Only a Doctor can write prescriptions.',
  role_held: 'A User still holds that Role, so it cannot be deleted.',
};

/** Answers with the Role, or with why there is none. */
function send(res: Response, role: object | keyof typeof REFUSALS | undefined, status = 200) {
  if (!role) {
    res.status(404).json({ error: { code: 'not_found', message: 'That Role was not found.' } });
  } else if (typeof role === 'string') {
    res.status(409).json({ error: { code: role, message: REFUSALS[role] } });
  } else {
    res.status(status).json(role);
  }
}

export const roleController = (service: RoleService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json({ roles: await service.list() });
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NameInput;
    send(res, await service.add(body.name), 201);
  };

  const rename: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as RenameInput;
    send(res, await service.rename(params.roleId, body.name));
  };

  const remove: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as RoleInput;
    send(res, await service.remove(params.roleId));
  };

  const restore: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as RoleInput;
    send(res, await service.restore(params.roleId));
  };

  const setRights: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as RightsInput;
    send(res, await service.setRights(params.roleId, params.module, body.actions));
  };

  return { list, add, rename, remove, restore, setRights };
};

export type RoleController = ReturnType<typeof roleController>;
