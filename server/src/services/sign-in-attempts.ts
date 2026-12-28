const LIMIT = 5;
const BLOCK_MS = 15 * 60 * 1000;

/**
 * Failed sign-ins in a row for each username, held in memory: a restart clears
 * them. An attempt is counted before its password is checked, and forgotten if
 * it succeeds, so that guesses sent at the same time cannot all get through.
 */
export function signInAttempts(now: () => Date) {
  const attempts = new Map<string, { count: number; blockedUntil?: number }>();

  return {
    /** Counts an attempt, unless the username is blocked. Returns whether it may go ahead. */
    begin(name: string): boolean {
      const time = now().getTime();
      let entry = attempts.get(name);
      if (entry?.blockedUntil !== undefined) {
        if (time < entry.blockedUntil) return false;
        entry = undefined;
      }
      const count = (entry?.count ?? 0) + 1;
      attempts.set(name, count < LIMIT ? { count } : { count, blockedUntil: time + BLOCK_MS });
      return true;
    },

    succeeded: (name: string) => void attempts.delete(name),
  };
}
