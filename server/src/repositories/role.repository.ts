import type { BuiltIn, Ticks } from '../services/rights.js';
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
  /** Adds those whose built-in identity no stored Role has, deleted ones included. */
  addMissingBuiltIn: (roles: Role[]) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<Role>('roles');
      const stored = new Set((await repository.list()).map((role) => role.builtIn));
      for (const role of roles) if (!stored.has(role.builtIn)) await repository.add(role);
    }),
});

export type RoleRepository = ReturnType<typeof roleRepository>;
