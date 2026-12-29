import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { syncDirectory, writeJsonAtomic } from './atomic-file.js';
import type { Entity, Fields, Repository, StoredRecord } from './repository.js';

/** One entry per table; each becomes `<name>.json`. */
export type Seed = Record<string, object[]>;

type Row = StoredRecord & Record<string, unknown>;

/** Writes made through this are saved together when the transaction callback returns. */
export interface Transaction<Name extends string> {
  repository<T extends object>(table: Name): Repository<T>;
}

export interface Store<Name extends string> {
  /** The data directory, for what is kept beside the tables. */
  readonly dir: string;
  repository<T extends object>(table: Name): Repository<T>;
  transaction<R>(work: (tx: Transaction<Name>) => Promise<R>): Promise<R>;
  /** Throws if any table cannot be read. */
  check(): Promise<void>;
}

// Holds the pending multi-file save. Once it is on disk, the save will complete.
const JOURNAL = '.journal.json';
// The tables that have been created, so a lost file is not taken for a first start.
const CREATED = '.tables.json';
// The process id of the server using the directory.
const LOCK = '.lock';

function isRunning(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM means it exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

async function lock(dir: string): Promise<void> {
  const path = join(dir, LOCK);
  try {
    await writeFile(path, String(process.pid), { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const owner = Number(await readFile(path, 'utf8'));
    if (owner !== process.pid && isRunning(owner)) {
      throw new Error(
        `${dir} is already in use by process ${owner}. If it is not a server, delete ${path}`,
        { cause: error },
      );
    }
    await writeFile(path, String(process.pid));
  }
}

async function readJson<T>(path: string): Promise<T | undefined> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    // The parser's own message quotes the file, which may be patient data.
    throw new Error(`${path} is not valid JSON`);
  }
}

/**
 * All access goes through one queue, so writes cannot overwrite each other and
 * reads never see half of a transaction. This holds within ONE server process:
 * never run two servers on the same data directory.
 */
export async function openStore<S extends Seed>(options: {
  dir: string;
  seed: S;
}): Promise<Store<keyof S & string>> {
  type Name = keyof S & string;
  const { dir, seed } = options;
  const pathOf = (table: string) => join(dir, `${table}.json`);
  const journalPath = join(dir, JOURNAL);
  const inTransaction = new AsyncLocalStorage<{ open: boolean }>();
  let tail: Promise<unknown> = Promise.resolve();

  async function readTable(table: string): Promise<Row[]> {
    const rows = await readJson<unknown>(pathOf(table));
    if (!Array.isArray(rows)) throw new Error(`${pathOf(table)} is missing or is not a list`);
    return rows as Row[];
  }

  async function applyJournal(tables: Record<string, Row[]>): Promise<void> {
    for (const [table, rows] of Object.entries(tables)) await writeJsonAtomic(pathOf(table), rows);
    await rm(journalPath);
    await syncDirectory(dir);
  }

  /** Finishes a multi-file save that a crash or disk error interrupted. */
  async function recover(): Promise<void> {
    const pending = await readJson<Record<string, Row[]>>(journalPath);
    if (pending) await applyJournal(pending);
  }

  async function commit(changed: Map<string, Row[]>): Promise<void> {
    const [first] = changed;
    if (!first) return;
    if (changed.size === 1) return writeJsonAtomic(pathOf(first[0]), first[1]);
    const tables = Object.fromEntries(changed);
    try {
      await writeJsonAtomic(journalPath, tables);
    } catch (error) {
      // The caller will be told it failed, so it must not be applied later.
      await rm(journalPath, { force: true });
      throw error;
    }
    // The journal is on disk, so the save will happen: reporting a failure now
    // would invite a retry and a duplicate. recover() finishes it.
    await applyJournal(tables).catch((error: Error) => {
      console.error('A save will be finished later:', error.message);
    });
  }

  function enqueue<R>(job: () => Promise<R>): Promise<R> {
    if (inTransaction.getStore()?.open) {
      // It would wait for the transaction that is waiting for it.
      return Promise.reject(new Error('Inside a transaction, use tx.repository()'));
    }
    const result = tail.then(async () => {
      await recover();
      return job();
    });
    tail = result.catch(() => undefined);
    return result;
  }

  function transaction<R>(work: (tx: Transaction<Name>) => Promise<R>): Promise<R> {
    return enqueue(async () => {
      const loaded = new Map<string, Row[]>();
      const changed = new Map<string, Row[]>();
      const state = { open: true };
      const writes: Promise<unknown>[] = [];
      const track = <V>(write: Promise<V>): Promise<V> => {
        writes.push(write);
        return write;
      };

      async function load(table: string): Promise<Row[]> {
        if (!state.open) throw new Error('This transaction has already ended');
        let rows = loaded.get(table);
        if (!rows) {
          const fromDisk = await readTable(table);
          // Another call may have loaded it while we were reading.
          rows = loaded.get(table) ?? fromDisk;
          loaded.set(table, rows);
        }
        return rows;
      }

      function repository<T extends object>(table: Name): Repository<T> {
        const view = (row: Row) => structuredClone(row) as unknown as Entity<T>;
        return {
          async list() {
            return (await load(table)).map(view);
          },
          async get(id) {
            const row = (await load(table)).find((r) => r.id === id);
            return row && view(row);
          },
          add(fields) {
            // Copied now, so later changes by the caller are not saved.
            const copy = structuredClone(fields) as object;
            return track(
              (async () => {
                const rows = await load(table);
                const now = new Date().toISOString();
                const row = { ...copy, id: randomUUID(), createdAt: now, updatedAt: now } as Row;
                rows.push(row);
                changed.set(table, rows);
                return view(row);
              })(),
            );
          },
          update(id, changes) {
            const copy = structuredClone(changes) as Partial<Fields<T>> as object;
            return track(
              (async () => {
                const rows = await load(table);
                const index = rows.findIndex((r) => r.id === id);
                const current = rows[index];
                if (!current) return undefined;
                const row: Row = {
                  ...current,
                  ...copy,
                  id: current.id,
                  createdAt: current.createdAt,
                  updatedAt: new Date().toISOString(),
                };
                rows[index] = row;
                changed.set(table, rows);
                return view(row);
              })(),
            );
          },
          delete(id) {
            return track(
              (async () => {
                const rows = await load(table);
                const index = rows.findIndex((r) => r.id === id);
                if (index < 0) return false;
                rows.splice(index, 1);
                changed.set(table, rows);
                return true;
              })(),
            );
          },
        };
      }

      try {
        const result = await inTransaction.run(state, () => work({ repository }));
        await Promise.all(writes);
        state.open = false;
        await commit(changed);
        return result;
      } finally {
        state.open = false;
        await Promise.allSettled(writes);
      }
    });
  }

  await mkdir(dir, { recursive: true, mode: 0o700 });
  await lock(dir);
  for (const name of await readdir(dir)) {
    if (name.endsWith('.tmp')) await rm(join(dir, name), { force: true });
  }
  await enqueue(async () => {
    const createdPath = join(dir, CREATED);
    const created = new Set((await readJson<string[]>(createdPath)) ?? []);
    for (const [table, rows] of Object.entries(seed)) {
      if ((await readJson(pathOf(table))) === undefined) {
        if (created.has(table)) {
          throw new Error(`${pathOf(table)} is missing. Restore it from a backup`);
        }
        await writeJsonAtomic(pathOf(table), rows);
      }
      created.add(table);
    }
    await writeJsonAtomic(createdPath, [...created]);
  });

  return {
    dir,
    repository<T extends object>(table: Name): Repository<T> {
      const run = <R>(use: (repo: Repository<T>) => Promise<R>) =>
        transaction((tx) => use(tx.repository<T>(table)));
      return {
        list: () => run((r) => r.list()),
        get: (id) => run((r) => r.get(id)),
        add: (fields) => run((r) => r.add(fields)),
        update: (id, changes) => run((r) => r.update(id, changes)),
        delete: (id) => run((r) => r.delete(id)),
      };
    },
    transaction,
    check: () =>
      enqueue(async () => {
        for (const table of Object.keys(seed)) await readTable(table);
      }),
  };
}
