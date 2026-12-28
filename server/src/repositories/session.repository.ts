import type { Store } from './json-store.js';

export interface Session {
  tokenHash: string;
  userId: string;
}

export const sessionRepository = (store: Pick<Store<'sessions'>, 'repository'>) => ({
  async findByTokenHash(tokenHash: string) {
    const sessions = await store.repository<Session>('sessions').list();
    return sessions.find((session) => session.tokenHash === tokenHash);
  },
  add: (session: Session) => store.repository<Session>('sessions').add(session),
});

export type SessionRepository = ReturnType<typeof sessionRepository>;
