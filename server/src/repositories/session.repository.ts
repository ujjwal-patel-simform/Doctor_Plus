import type { Store } from './json-store.js';
import type { Repository } from './repository.js';
import type { User } from './user.repository.js';

export interface Session {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

/** For a transaction that must end sessions along with another change. */
export async function deleteSessions(
  repository: Repository<Session>,
  match: (session: Session) => boolean,
) {
  for (const session of await repository.list()) {
    if (match(session)) await repository.delete(session.id);
  }
}

export const sessionRepository = (
  store: Pick<Store<'sessions' | 'users'>, 'repository' | 'transaction'>,
) => ({
  async findByTokenHash(tokenHash: string) {
    const sessions = await store.repository<Session>('sessions').list();
    return sessions.find((session) => session.tokenHash === tokenHash);
  },
  /**
   * Saves the session, and removes the stale ones in the same save. No session
   * if its User is disabled or deleted, which is passed back: they may have been
   * since signing in began.
   */
  add: (session: Session, stale: (s: Session) => boolean) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<Session>('sessions');
      const user = await tx.repository<User>('users').get(session.userId);
      if (user?.deleted) return 'deleted';
      if (user?.status === 'disabled') return 'disabled';
      await deleteSessions(repository, stale);
      await repository.add(session);
      return undefined;
    }),
  deleteByTokenHash: (tokenHash: string) =>
    store.transaction((tx) =>
      deleteSessions(tx.repository<Session>('sessions'), (s) => s.tokenHash === tokenHash),
    ),
});

export type SessionRepository = ReturnType<typeof sessionRepository>;
