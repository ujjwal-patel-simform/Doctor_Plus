import type { Store } from './json-store.js';

export interface User {
  username: string;
  passwordHash: string;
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
});

export type UserRepository = ReturnType<typeof userRepository>;
