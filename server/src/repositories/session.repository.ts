import type { Store } from './json-store.js';
import type { Repository } from './repository.js';

export interface Session {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

export const sessionRepository = (store: Pick<Store<'sessions'>, 'repository' | 'transaction'>) => {
  const deleteWhere = async (repository: Repository<Session>, match: (s: Session) => boolean) => {
    for (const session of await repository.list()) {
      if (match(session)) await repository.delete(session.id);
    }
  };

  return {
    async findByTokenHash(tokenHash: string) {
      const sessions = await store.repository<Session>('sessions').list();
      return sessions.find((session) => session.tokenHash === tokenHash);
    },
    /** Saves the session, and removes the stale ones in the same save. */
    add: (session: Session, stale: (s: Session) => boolean) =>
      store.transaction(async (tx) => {
        const repository = tx.repository<Session>('sessions');
        await deleteWhere(repository, stale);
        await repository.add(session);
      }),
    deleteByTokenHash: (tokenHash: string) =>
      store.transaction((tx) =>
        deleteWhere(tx.repository<Session>('sessions'), (s) => s.tokenHash === tokenHash),
      ),
  };
};

export type SessionRepository = ReturnType<typeof sessionRepository>;
