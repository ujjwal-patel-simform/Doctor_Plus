import type { BuiltIn, Ticks } from '../services/rights.js';
import type { Entity } from './repository.js';
import type { Store } from './json-store.js';

export interface Role {
  /** Set only on Admin, Doctor and Manager. */
  builtIn: BuiltIn | null;
  name: string;
  ticks: Ticks;
  deleted: boolean;
}

export const roleRepository = (store: Pick<Store<'roles'>, 'repository' | 'transaction'>) => ({
  list: () => store.repository<Role>('roles').list(),
  get: (id: string) => store.repository<Role>('roles').get(id),
  /**
   * Adds a Role in one step with reading the others. `create` returns the Role,
   * or a refusal, which is passed back and saves nothing.
   */
  add: <Refusal extends string>(create: (all: Entity<Role>[]) => Role | Refusal) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<Role>('roles');
      const result = create(await repository.list());
      return typeof result === 'string' ? result : repository.add(result);
    }),
  /**
   * Reads and changes a Role in one step. `change` returns the fields to save,
   * or a refusal, which is passed back and saves nothing. Undefined when there
   * is no such Role, or it is deleted.
   */
  change: <Refusal extends string>(
    id: string,
    change: (role: Entity<Role>, all: Entity<Role>[]) => Partial<Role> | Refusal,
  ) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<Role>('roles');
      const all = await repository.list();
      const role = all.find((r) => r.id === id);
      if (!role || role.deleted) return undefined;
      const result = change(role, all);
      return typeof result === 'string' ? result : repository.update(id, result);
    }),
  /** Adds those whose built-in identity no stored Role has, deleted ones included. */
  addMissingBuiltIn: (roles: Role[]) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<Role>('roles');
      const stored = new Set((await repository.list()).map((role) => role.builtIn));
      for (const role of roles) if (!stored.has(role.builtIn)) await repository.add(role);
    }),
});

export type RoleRepository = ReturnType<typeof roleRepository>;
