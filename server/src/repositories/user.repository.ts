import type { Store } from './json-store.js';

export interface User {
  username: string;
  passwordHash: string;
  /** A User without one has no rights. */
  roleId?: string;
}

export const userRepository = (store: Pick<Store<'users'>, 'repository' | 'transaction'>) => ({
  list: () => store.repository<User>('users').list(),
  get: (id: string) => store.repository<User>('users').get(id),
  /** Saves all of them together, and only if there are no Users yet. */
  addIfNone: (users: () => Promise<User[]>) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<User>('users');
      if ((await repository.list()).length > 0) return;
      for (const user of await users()) await repository.add(user);
    }),
  /** Gives each named User their Role, if they are stored without one. */
  addMissingRoles: (roleIds: Map<string, string>) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<User>('users');
      for (const user of await repository.list()) {
        const roleId = roleIds.get(user.username.toLowerCase());
        if (roleId && !user.roleId) await repository.update(user.id, { roleId });
      }
    }),
});

export type UserRepository = ReturnType<typeof userRepository>;
