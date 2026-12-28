import type { RoleRepository } from '../repositories/role.repository.js';
import { BUILT_IN_ROLES, effectiveRights } from './rights.js';

export const roleService = (repository: RoleRepository) => ({
  createBuiltInRoles: () =>
    repository.addMissingBuiltIn(BUILT_IN_ROLES.map((role) => ({ ...role, deleted: false }))),

  /** Every Role, deleted ones included, with the ticks that are in force. */
  async list() {
    return (await repository.list()).map((role) => {
      const { id, builtIn, name, deleted } = role;
      return { id, builtIn, name, deleted, rights: effectiveRights(role) };
    });
  },
});

export type RoleService = ReturnType<typeof roleService>;
