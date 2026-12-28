import { createHash, randomBytes } from 'node:crypto';
import type { Session, SessionRepository } from '../repositories/session.repository.js';
import type { UserRepository } from '../repositories/user.repository.js';
import { hashPassword, verifyPassword } from './password.js';
import { signInAttempts } from './sign-in-attempts.js';

const hashToken = (token: string) => createHash('sha256').update(token).digest('base64');

const LIFETIME_MS = 12 * 60 * 60 * 1000;

export async function sessionService(
  users: UserRepository,
  sessions: SessionRepository,
  now: () => Date,
) {
  // Checked when there is no such username, so that it takes as long to refuse.
  const dummyHash = await hashPassword(randomBytes(32).toString('base64'));

  const attempts = signInAttempts(now);

  // A session saved without an expiry time counts as expired.
  const expired = (session: Session) => !(now().getTime() < Date.parse(session.expiresAt));

  return {
    /**
     * Returns 'blocked' after too many failures for this username, and undefined
     * when the username or password is wrong.
     */
    async signIn(username: string, password: string) {
      const name = username.trim().toLowerCase();
      if (!attempts.begin(name)) return 'blocked';
      const user = (await users.list()).find((u) => u.username.toLowerCase() === name);
      const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
      if (!user || !matches) return undefined;
      attempts.succeeded(name);

      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(now().getTime() + LIFETIME_MS).toISOString();
      await sessions.add({ tokenHash: hashToken(token), userId: user.id, expiresAt }, expired);
      return { token, username: user.username };
    },

    /** Ends the session with this token, if there is one. */
    signOut: (token: string) => sessions.deleteByTokenHash(hashToken(token)),

    /** The User signed in with this token, if any. */
    async read(token: string) {
      const session = await sessions.findByTokenHash(hashToken(token));
      if (!session || expired(session)) return undefined;
      const user = await users.get(session.userId);
      return user && { username: user.username };
    },
  };
}

export type SessionService = Awaited<ReturnType<typeof sessionService>>;
