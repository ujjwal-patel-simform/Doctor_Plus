import type { Entity } from './repository.js';
import type { Store } from './json-store.js';
import type { Role } from './role.repository.js';
import { deleteSessions, type Session } from './session.repository.js';

export interface User {
  username: string;
  passwordHash: string;
  /** A User without one has no rights. */
  roleId?: string;
  name?: string;
  email?: string;
  phone?: string;
  /** A User without one is active. */
  status?: 'active' | 'disabled';
  /** A deleted User is kept, and can be restored. */
  deleted?: boolean;
  /** This and the five below are a Doctor's. They stay if the Role changes. */
  registrationNo?: string;
  speciality?: string;
  qualification?: string;
  fee?: number | null;
  clinicName?: string;
  clinicAddress?: string;
  /** Changes each time the logo file does. A User without one has no logo. */
  logoVersion?: string;
  /** The id of who added them. A User stored before this was recorded has none. */
  addedById?: string;
  /**
   * When and by whom (an id) a person last changed them. The app's own saves
   * leave both alone, so the record's `updatedAt` cannot stand in for them.
   */
  lastUpdatedAt?: string;
  lastUpdatedById?: string;
}

export type DoctorDetails = Pick<
  User,
  'registrationNo' | 'speciality' | 'qualification' | 'fee' | 'clinicName' | 'clinicAddress'
>;

/** What a sample User is given if stored without it. */
export type SampleDetails = Pick<User, 'roleId' | 'name' | 'email' | 'registrationNo'>;

type Change<Result extends string | undefined> = (
  user: Entity<User>,
  users: Entity<User>[],
  roles: Entity<Role>[],
) => Partial<User> | Result | Promise<Partial<User> | Result>;

export const userRepository = (
  store: Pick<Store<'users' | 'roles' | 'sessions'>, 'repository' | 'transaction'>,
) => {
  const changeUser = <Result extends string | undefined>(id: string, change: Change<Result>) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<User>('users');
      const all = await repository.list();
      const user = all.find((u) => u.id === id);
      if (!user) return undefined;
      const result = await change(user, all, await tx.repository<Role>('roles').list());
      if (typeof result !== 'object') return result;
      if (result.status === 'disabled' || result.deleted) {
        await deleteSessions(tx.repository<Session>('sessions'), (s) => s.userId === id);
      }
      return repository.update(id, result);
    });
  return {
  list: () => store.repository<User>('users').list(),
  get: (id: string) => store.repository<User>('users').get(id),
  /** Saves all of them together, and only if there are no Users yet. */
  addIfNone: (users: () => Promise<User[]>) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<User>('users');
      if ((await repository.list()).length > 0) return;
      for (const user of await users()) await repository.add(user);
    }),
  /**
   * Adds a User in one step with reading the other Users and the Roles.
   * `create` returns the User, or a refusal, which is passed back and saves
   * nothing.
   */
  add: <Refusal extends string>(
    create: (users: Entity<User>[], roles: Entity<Role>[]) => User | Refusal,
  ) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<User>('users');
      const result = create(await repository.list(), await tx.repository<Role>('roles').list());
      return typeof result === 'string' ? result : repository.add(result);
    }),
  /**
   * Reads and changes a User in one step with reading the others and the Roles.
   * `change` returns the fields to save, or a refusal, which is passed back and
   * saves nothing. Undefined when there is no such User, or they are deleted. A
   * User saved as disabled or deleted loses their sessions in the same step.
   */
  change: <Refusal extends string>(id: string, change: Change<Refusal>) =>
    changeUser(id, (user, users, roles) =>
      user.deleted ? undefined : change(user, users, roles),
    ),
  /** As `change`, but reaches deleted Users too. */
  changeIncludingDeleted: <Refusal extends string>(id: string, change: Change<Refusal>) =>
    changeUser(id, change),
  /** Gives each named User those of their details that they are stored without. */
  addMissingDetails: (details: Map<string, SampleDetails>) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<User>('users');
      for (const user of await repository.list()) {
        const wanted = Object.entries(details.get(user.username.toLowerCase()) ?? {});
        const missing = wanted.filter(([field]) => !user[field as keyof SampleDetails]);
        if (missing.length) await repository.update(user.id, Object.fromEntries(missing));
      }
    }),
  };
};

export type UserRepository = ReturnType<typeof userRepository>;
