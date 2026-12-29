import { createHash, randomBytes } from 'node:crypto';
import type { RoleRepository } from '../repositories/role.repository.js';
import type { Session, SessionRepository } from '../repositories/session.repository.js';
import type { Entity } from '../repositories/repository.js';
import type { User, UserRepository } from '../repositories/user.repository.js';
import { hashPassword, verifyPassword } from './password.js';
import { effectiveRights } from './rights.js';
import { signInAttempts } from './sign-in-attempts.js';

const hashToken = (token: string) => createHash('sha256').update(token).digest('base64');

const LIFETIME_MS = 12 * 60 * 60 * 1000;

export async function sessionService(
  users: UserRepository,
  roles: RoleRepository,
  sessions: SessionRepository,
  now: () => Date,
) {
  // Checked when there is no such username, so that it takes as long to refuse.
  const dummyHash = await hashPassword(randomBytes(32).toString('base64'));

  const attempts = signInAttempts(now);

  // A session saved without an expiry time counts as expired.
  const expired = (session: Session) => !(now().getTime() < Date.parse(session.expiresAt));

  /** What a signed-in User is told about themselves, read afresh each time. */
  async function describe(user: Entity<User>) {
    const role = user.roleId ? await roles.get(user.roleId) : undefined;
    return {
      id: user.id,
      username: user.username,
      role: role ? { id: role.id, builtIn: role.builtIn, name: role.name } : null,
      rights: effectiveRights(role),
    };
  }

  return {
    /**
     * Returns 'blocked' after too many failures for this username, undefined
     * when the username or password is wrong or the User is deleted, and
     * 'disabled' when both are right but the User is disabled.
     */
    async signIn(username: string, password: string) {
      const name = username.trim().toLowerCase();
      if (!attempts.begin(name)) return 'blocked';
      const user = (await users.list()).find((u) => u.username.toLowerCase() === name);
      const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
      if (!user || user.deleted || !matches) return undefined;
      attempts.succeeded(name);

      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(now().getTime() + LIFETIME_MS).toISOString();
      const session = { tokenHash: hashToken(token), userId: user.id, expiresAt };
      const refused = await sessions.add(session, expired);
      if (refused) return refused === 'deleted' ? undefined : refused;
      return { token, user: await describe(user) };
    },

    /** Ends the session with this token, if there is one. */
    signOut: (token: string) => sessions.deleteByTokenHash(hashToken(token)),

    /** The User signed in with this token, if any. */
    async read(token: string) {
      const session = await sessions.findByTokenHash(hashToken(token));
      if (!session || expired(session)) return undefined;
      const user = await users.get(session.userId);
      return user && describe(user);
    },
  };
}

export type SessionService = Awaited<ReturnType<typeof sessionService>>;
