import type { Entity } from '../repositories/repository.js';
import type { Role, RoleRepository } from '../repositories/role.repository.js';
import { BUILT_IN_ROLES, effectiveRights, tickedRow, type Action, type Module } from './rights.js';

/** A Role as callers see it, with the ticks that are in force. */
function describe(role: Entity<Role>) {
  const { id, builtIn, name, deleted } = role;
  return { id, builtIn, name, deleted, rights: effectiveRights(role) };
}

/** Names are unique ignoring capitals, counting deleted Roles, so restoring never clashes. */
const isUsed = (name: string, roles: { name: string }[]) =>
  roles.some((role) => role.name.toLowerCase() === name.toLowerCase());

/** Why a row of ticks is refused. */
type Refusal = Extract<ReturnType<typeof tickedRow>, string>;

export const roleService = (repository: RoleRepository) => ({
  createBuiltInRoles: () =>
    repository.addMissingBuiltIn(BUILT_IN_ROLES.map((role) => ({ ...role, deleted: false }))),

  /** Every Role, deleted ones included. */
  async list() {
    return (await repository.list()).map(describe);
  },

  /** Adds a Role with nothing ticked. The name must already be trimmed. */
  async add(name: string) {
    const result = await repository.add<'name_taken'>((all) =>
      isUsed(name, all) ? 'name_taken' : { builtIn: null, name, ticks: {}, deleted: false },
    );
    return typeof result === 'object' ? describe(result) : result;
  },

  /**
   * Renames a Role. The name must already be trimmed. Undefined when there is no
   * such Role, or it is deleted.
   */
  async rename(id: string, name: string) {
    const result = await repository.change<'admin_name_fixed' | 'name_taken'>(id, (role, all) => {
      if (role.builtIn === 'admin') return 'admin_name_fixed';
      const others = all.filter((other) => other.id !== id);
      return isUsed(name, others) ? 'name_taken' : { name };
    });
    return typeof result === 'object' ? describe(result) : result;
  },

  /** Keeps the Role's name and ticks. Undefined when there is no such Role to delete. */
  async remove(id: string) {
    const result = await repository.softDelete(id, (role, held) => {
      if (role.builtIn === 'admin') return 'admin_cannot_be_deleted';
      return held ? 'role_held' : undefined;
    });
    return typeof result === 'object' ? describe(result) : result;
  },

  /** Brings back a deleted Role. Undefined when there is no such Role. */
  async restore(id: string) {
    const result = await repository.restore(id);
    return result && describe(result);
  },

  /**
   * Replaces the four actions of one Role and Module. Undefined when there is no
   * such Role, or it is deleted.
   */
  async setRights(id: string, module: Module, actions: Action[]) {
    const result = await repository.change<Refusal>(id, (role) => {
      const row = tickedRow(role, module, actions);
      return typeof row === 'string' ? row : { ticks: { ...role.ticks, [module]: row } };
    });
    return typeof result === 'object' ? describe(result) : result;
  },
});

export type RoleService = ReturnType<typeof roleService>;
