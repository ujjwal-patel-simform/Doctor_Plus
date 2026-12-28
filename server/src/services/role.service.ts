import type { Entity } from '../repositories/repository.js';
import type { Role, RoleRepository } from '../repositories/role.repository.js';
import { BUILT_IN_ROLES, effectiveRights, tickedRow, type Action, type Module } from './rights.js';

/** A Role as callers see it, with the ticks that are in force. */
function describe(role: Entity<Role>) {
  const { id, builtIn, name, deleted } = role;
  return { id, builtIn, name, deleted, rights: effectiveRights(role) };
}

export const roleService = (repository: RoleRepository) => ({
  createBuiltInRoles: () =>
    repository.addMissingBuiltIn(BUILT_IN_ROLES.map((role) => ({ ...role, deleted: false }))),

  /** Every Role, deleted ones included. */
  async list() {
    return (await repository.list()).map(describe);
  },

  /**
   * Replaces the four actions of one Role and Module. Undefined when there is no
   * such Role, or it is deleted.
   */
  async setRights(id: string, module: Module, actions: Action[]) {
    const result = await repository.changeTicks(id, (role) => {
      const row = tickedRow(role, module, actions);
      return typeof row === 'string' ? row : { ...role.ticks, [module]: row };
    });
    return typeof result === 'object' ? describe(result) : result;
  },
});

export type RoleService = ReturnType<typeof roleService>;
