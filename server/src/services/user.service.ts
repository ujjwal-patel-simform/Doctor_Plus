import type { RoleRepository } from '../repositories/role.repository.js';
import type { UserRepository } from '../repositories/user.repository.js';
import { hashPassword } from './password.js';
import type { BuiltIn } from './rights.js';

/** The sample Users, and the built-in Role each holds. */
const FIRST_USERS = new Map<string, BuiltIn>([
  ['admin', 'admin'],
  ['manager', 'manager'],
  ['meera', 'doctor'],
]);

export const userService = (users: UserRepository, roles: RoleRepository) => ({
  /** Creates them if there are no Users, and gives a Role to any stored without one. */
  async createFirstUsers(startingPassword: string) {
    const builtIn = await roles.list();
    const roleIds = new Map<string, string>();
    for (const [username, identity] of FIRST_USERS) {
      const role = builtIn.find((r) => r.builtIn === identity && !r.deleted);
      if (role) roleIds.set(username, role.id);
    }
    await users.addIfNone(() =>
      Promise.all(
        [...FIRST_USERS.keys()].map(async (username) => ({
          username,
          passwordHash: await hashPassword(startingPassword),
        })),
      ),
    );
    await users.addMissingRoles(roleIds);
  },
});
