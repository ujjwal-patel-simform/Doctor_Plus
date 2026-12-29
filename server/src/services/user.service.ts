import type { Entity } from '../repositories/repository.js';
import type { Role, RoleRepository } from '../repositories/role.repository.js';
import type { SampleDetails, User, UserRepository } from '../repositories/user.repository.js';
import { hashPassword } from './password.js';
import type { BuiltIn } from './rights.js';

/** The sample Users, and the built-in Role each holds. */
const FIRST_USERS = new Map<string, { builtIn: BuiltIn; name: string }>([
  ['admin', { builtIn: 'admin', name: 'Asha Admin' }],
  ['manager', { builtIn: 'manager', name: 'Nisha Manager' }],
  ['meera', { builtIn: 'doctor', name: 'Dr Meera Shah' }],
]);

export type NewUser = Required<Omit<User, 'passwordHash'>>;

/** A User as callers see them. Never holds the password hash. */
function describe(user: Entity<User>) {
  const { id, username, name = '', email = '', phone = '', roleId = null } = user;
  return { id, username, name, email, phone, roleId, status: user.status ?? 'active' };
}

type Refusal = 'username_taken' | 'email_taken' | 'role_unavailable';

const same = (a: string | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();

/** Editing leaves the status as it is. */
export type UserDetails = Omit<NewUser, 'status'>;

/** Why these details cannot be saved beside the other Users, if they cannot. */
function refusal(
  fields: UserDetails,
  others: Entity<User>[],
  roles: Entity<Role>[],
): Refusal | undefined {
  if (others.some((user) => same(user.username, fields.username))) return 'username_taken';
  if (others.some((user) => same(user.email, fields.email))) return 'email_taken';
  const role = roles.find((r) => r.id === fields.roleId);
  if (!role || role.deleted) return 'role_unavailable';
  return undefined;
}

export const userService = (
  users: UserRepository,
  roles: RoleRepository,
  startingPassword: string,
) => ({
  async list() {
    return (await users.list()).map(describe);
  },

  /** Adds a User with the Starting password. The text must already be trimmed. */
  async add(fields: NewUser) {
    const passwordHash = await hashPassword(startingPassword);
    const result = await users.add<Refusal>(
      (all, allRoles) => refusal(fields, all, allRoles) ?? { ...fields, passwordHash },
    );
    return typeof result === 'object' ? describe(result) : result;
  },

  /**
   * Replaces a User's details. The text must already be trimmed. `editorId` is
   * the id of whoever is editing, who cannot change their own Role.
   * Undefined when there is no such User.
   */
  async edit(id: string, fields: UserDetails, editorId: string) {
    const result = await users.change<Refusal | 'own_role'>(id, (user, all, allRoles) => {
      if (id === editorId && user.roleId !== fields.roleId) return 'own_role';
      const others = all.filter((other) => other.id !== id);
      return refusal(fields, others, allRoles) ?? fields;
    });
    return typeof result === 'object' ? describe(result) : result;
  },

  /** Creates the sample Users if there are no Users, and completes any stored without details. */
  async createFirstUsers() {
    const builtIn = await roles.list();
    const details = new Map<string, SampleDetails>();
    for (const [username, { builtIn: identity, name }] of FIRST_USERS) {
      const role = builtIn.find((r) => r.builtIn === identity && !r.deleted);
      details.set(username, {
        name,
        email: `${username}@example.com`,
        ...(role && { roleId: role.id }),
      });
    }
    await users.addIfNone(() =>
      Promise.all(
        [...FIRST_USERS.keys()].map(async (username) => ({
          username,
          passwordHash: await hashPassword(startingPassword),
        })),
      ),
    );
    await users.addMissingDetails(details);
  },
});

export type UserService = ReturnType<typeof userService>;
