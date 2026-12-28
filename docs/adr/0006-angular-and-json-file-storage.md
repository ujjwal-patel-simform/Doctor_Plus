# Angular client and JSON file storage

The client is Angular, not React, and data is kept in one JSON file per table under `server/data`, not in PostgreSQL through Prisma. This replaces the stack first agreed, and the managed database in [ADR 0003](0003-managed-hosting-in-india.md); hosting in India stands. Only repositories know the data is in files, so a database can replace them later.

## Consequences

- Exactly one API process may use a data directory. A second one would overwrite the first one's writes.
- The host needs a persistent, encrypted disk. Backups and restores are ours to set up, since no managed database does them.
- Every save rewrites a whole table and saves run one at a time, so saving slows as records grow.
- The files have no queries or constraints: clinic scoping (ADR 0001) and uniqueness must be enforced in code.
