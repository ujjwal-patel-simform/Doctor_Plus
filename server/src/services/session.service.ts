import { createHash, randomBytes } from 'node:crypto';
import type { SessionRepository } from '../repositories/session.repository.js';
import type { UserRepository } from '../repositories/user.repository.js';
import { hashPassword, verifyPassword } from './password.js';

const hashToken = (token: string) => createHash('sha256').update(token).digest('base64');

export async function sessionService(users: UserRepository, sessions: SessionRepository) {
  // Checked when there is no such username, so that it takes as long to refuse.
  const dummyHash = await hashPassword(randomBytes(32).toString('base64'));

  return {
    /** Returns undefined when the username or password is wrong. */
    async signIn(username: string, password: string) {
      const name = username.trim().toLowerCase();
      const user = (await users.list()).find((u) => u.username.toLowerCase() === name);
      const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
      if (!user || !matches) return undefined;

      const token = randomBytes(32).toString('base64url');
      await sessions.add({ tokenHash: hashToken(token), userId: user.id });
      return { token, username: user.username };
    },

    /** The User signed in with this token, if any. */
    async read(token: string) {
      const session = await sessions.findByTokenHash(hashToken(token));
      const user = session && (await users.get(session.userId));
      return user && { username: user.username };
    },
  };
}

export type SessionService = Awaited<ReturnType<typeof sessionService>>;
