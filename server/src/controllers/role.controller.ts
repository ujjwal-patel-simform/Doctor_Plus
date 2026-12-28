import type { RequestHandler } from 'express';
import type { RoleService } from '../services/role.service.js';

export const roleController = (service: RoleService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json({ roles: await service.list() });
  };

  return { list };
};

export type RoleController = ReturnType<typeof roleController>;
