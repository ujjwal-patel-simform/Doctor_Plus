import { spawnSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openStore } from '../src/repositories/json-store.js';
import { tempDir } from './temp-dir.js';

const seed = { users: [], patients: [] };

describe('JSON store', () => {
  it('saves all of 50 records added at the same time', async () => {
    const dir = await tempDir();
    const patients = (await openStore({ dir, seed })).repository<{ name: string }>('patients');
    const names = Array.from({ length: 50 }, (_, i) => `Patient ${i}`);

    await Promise.all(names.map((name) => patients.add({ name })));

    const saved = await patients.list();
    expect(saved.map((p) => p.name).sort()).toEqual([...names].sort());
    expect(new Set(saved.map((p) => p.id)).size).toBe(50);
  });

  it('still has the data after a restart', async () => {
    const dir = await tempDir();
    const before = (await openStore({ dir, seed })).repository<{ name: string }>('patients');
    const added = await before.add({ name: 'Asha Patel' });

    const after = (await openStore({ dir, seed })).repository<{ name: string }>('patients');

    expect(await after.list()).toEqual([added]);
  });

  it('saves nothing when a transaction fails', async () => {
    const store = await openStore({ dir: await tempDir(), seed });

    const failed = store.transaction(async (tx) => {
      await tx.repository<{ name: string }>('users').add({ name: 'Dr Meera' });
      await tx.repository<{ name: string }>('patients').add({ name: 'Asha Patel' });
      throw new Error('stop');
    });

    await expect(failed).rejects.toThrow('stop');
    expect(await store.repository('users').list()).toEqual([]);
    expect(await store.repository('patients').list()).toEqual([]);
  });

  it('finishes a half-done save to several files on the next start', async () => {
    const dir = await tempDir();
    const store = await openStore({ dir, seed });
    const patientsFile = join(dir, 'patients.json');

    await store.transaction(async (tx) => {
      await tx.repository<{ name: string }>('users').add({ name: 'Dr Meera' });
      await tx.repository<{ name: string }>('patients').add({ name: 'Asha Patel' });
      // A directory in the way makes the second file fail after the first is written.
      await rm(patientsFile);
      await mkdir(patientsFile);
    });
    // The save is already committed, so it succeeded; reads wait until it can be finished.
    await expect(store.repository('patients').list()).rejects.toThrow();
    await rm(patientsFile, { recursive: true });

    const restarted = await openStore({ dir, seed });

    expect(await restarted.repository('users').list()).toMatchObject([{ name: 'Dr Meera' }]);
    expect(await restarted.repository('patients').list()).toMatchObject([{ name: 'Asha Patel' }]);
  });

  it('gets, updates and deletes a record, keeping its id and creation time', async () => {
    const store = await openStore({ dir: await tempDir(), seed });
    const patients = store.repository<{ name: string; phone?: string }>('patients');
    const added = await patients.add({ name: 'Asha Patel' });

    const updated = await patients.update(added.id, { phone: '555-0200' });

    expect(updated).toMatchObject({
      id: added.id,
      createdAt: added.createdAt,
      name: 'Asha Patel',
      phone: '555-0200',
    });
    expect(await patients.get(added.id)).toEqual(updated);
    expect(await patients.delete(added.id)).toBe(true);
    expect(await patients.get(added.id)).toBeUndefined();
    expect(await patients.delete(added.id)).toBe(false);
  });

  it('refuses a damaged file and leaves it as it is, without quoting it', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, 'patients.json'), 'Asha Patel {');

    const opening = openStore({ dir, seed });

    await expect(opening).rejects.toThrow(/patients\.json is not valid JSON$/);
    expect(await readFile(join(dir, 'patients.json'), 'utf8')).toBe('Asha Patel {');
  });

  it('rejects use of the store from inside a transaction instead of hanging', async () => {
    const store = await openStore({ dir: await tempDir(), seed });

    const nested = store.transaction(() => store.repository('users').list());

    await expect(nested).rejects.toThrow('tx.repository()');
  });

  it('includes writes the transaction did not await', async () => {
    const store = await openStore({ dir: await tempDir(), seed });

    await store.transaction(async (tx) => {
      void tx.repository<{ name: string }>('patients').add({ name: 'Asha Patel' });
    });

    expect(await store.repository('patients').list()).toMatchObject([{ name: 'Asha Patel' }]);
  });

  it('is not affected by changes the caller makes to an object after adding it', async () => {
    const store = await openStore({ dir: await tempDir(), seed });
    const allergies = ['Penicillin'];

    await store.transaction(async (tx) => {
      await tx.repository<{ allergies: string[] }>('patients').add({ allergies });
      allergies.push('Ibuprofen');
    });

    expect(await store.repository('patients').list()).toMatchObject([
      { allergies: ['Penicillin'] },
    ]);
  });

  it('can be used by work a transaction started, once the transaction has ended', async () => {
    const store = await openStore({ dir: await tempDir(), seed });
    let later: Promise<unknown> = Promise.resolve();

    await store.transaction(async () => {
      later = new Promise((resolve) => setTimeout(resolve, 20)).then(() =>
        store.repository('users').list(),
      );
    });

    await expect(later).resolves.toEqual([]);
  });

  it('refuses a data directory another running server is using', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, '.lock'), String(process.ppid));

    await expect(openStore({ dir, seed })).rejects.toThrow('already in use');
  });

  it('takes over from a server that is no longer running', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, '.lock'), String(spawnSync(process.execPath, ['-e', '']).pid));

    await expect(openStore({ dir, seed })).resolves.toBeDefined();
  });

  it('does not replace a table that has disappeared with an empty one', async () => {
    const dir = await tempDir();
    await openStore({ dir, seed });
    await rm(join(dir, 'patients.json'));

    await expect(openStore({ dir, seed })).rejects.toThrow(/patients\.json is missing/);
  });

  it('creates the file for a table added in a later version', async () => {
    const dir = await tempDir();
    await openStore({ dir, seed: { users: [] } });

    const store = await openStore({ dir, seed });

    expect(await store.repository('patients').list()).toEqual([]);
  });
});
