import type { UserRepository } from '../repositories/user.repository.js';
import { hashPassword } from './password.js';

const FIRST_USERS = ['admin', 'manager', 'meera'];

export const userService = (repository: UserRepository) => ({
  createFirstUsers: (startingPassword: string) =>
    repository.addIfNone(() =>
      Promise.all(
        FIRST_USERS.map(async (username) => ({
          username,
          passwordHash: await hashPassword(startingPassword),
        })),
      ),
    ),
});
