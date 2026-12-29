import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

interface Row {
  id: string;
  username: string;
  addedBy: { id: string; name: string } | null;
  lastUpdated: { at: string; by: { id: string; name: string } } | null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function signedIn(app: Express, username: string) {
  const agent = request.agent(app);
  await agent.post('/api/session').send({ username, password: PASSWORD }).expect(200);
  return agent;
}

/** Starts at 09:00, and each `tick` moves on a minute. */
async function setUp(dir?: string) {
  let time = Date.parse('2026-12-29T09:00:00.000Z');
  const app = await appOn(dir ?? (await tempDir()), { now: () => new Date(time) });
  const tick = () => new Date((time += 60_000)).toISOString();
  const admin = await signedIn(app, 'admin');
  const list = async () => (await admin.get('/api/users')).body.users as Row[];
  const row = async (username: string) =>
    (await list()).find((user) => user.username === username)!;
  const roles = (await admin.get('/api/roles')).body.roles as { id: string; name: string }[];
  const roleId = (name: string) => roles.find((role) => role.name === name)!.id;
  return { app, admin, tick, list, row, roleId };
}

/** An Admin, and Ravi, a Doctor the Admin added. */
async function withRavi() {
  const context = await setUp();
  const { admin, row, roleId, tick } = context;
  const details = {
    name: 'Ravi Shah',
    username: 'ravi',
    email: 'ravi@example.com',
    phone: '',
    roleId: roleId('Doctor'),
    registrationNo: 'MH-7',
  };
  const addedAt = tick();
  const response = await admin.post('/api/users').send(details).expect(201);
  const ravi = response.body as Row;
  const by = async (username: string) => {
    const { id, name } = (await row(username)) as Row & { name: string };
    return { id, name };
  };
  const url = `/api/users/${ravi.id}`;
  return { ...context, details, ravi, url, addedAt, by };
}

describe('who added a User, and who last updated them', () => {
  it('are both set by adding them', async () => {
    const { ravi, row, by, addedAt } = await withRavi();

    const asha = await by('admin');
    expect(asha.name).toBe('Asha Admin');
    expect(ravi.addedBy).toEqual(asha);
    expect(ravi.lastUpdated).toEqual({ at: addedAt, by: asha });
    expect(await row('ravi')).toEqual(ravi);
  });

  type Context = Awaited<ReturnType<typeof withRavi>>;
  type Agent = Context['admin'];
  const changes: [string, (context: Context, agent: Agent) => request.Test][] = [
    ['an edit', ({ url, details }, agent) => agent.put(url).send(details)],
    [
      'a logo upload',
      ({ url }, agent) =>
        agent.put(`${url}/logo`).set('Content-Type', 'application/octet-stream').send(PNG),
    ],
    ['a logo removal', ({ url }, agent) => agent.delete(`${url}/logo`)],
    ['disabling', ({ url }, agent) => agent.put(`${url}/status`).send({ status: 'disabled' })],
    ['enabling', ({ url }, agent) => agent.put(`${url}/status`).send({ status: 'active' })],
    ['deleting', ({ url }, agent) => agent.delete(url)],
  ];

  /** A second Admin, so that the one who updates is not the one who added. */
  async function withBina(context: Context) {
    const { admin, roleId, app } = context;
    const bina = { name: 'Bina Admin', username: 'bina', email: 'bina@example.com' };
    await admin.post('/api/users').send({ ...bina, roleId: roleId('Admin') }).expect(201);
    return signedIn(app, 'bina');
  }

  it.each(changes)('records %s as the last update, leaving who added', async (_name, change) => {
    const context = await withRavi();
    const { row, by, tick, ravi } = context;
    const bina = await withBina(context);
    const changedAt = tick();

    const response = await change(context, bina);

    expect(response.status).toBe(200);
    const lastUpdated = { at: changedAt, by: await by('bina') };
    expect(response.body).toMatchObject({ addedBy: ravi.addedBy, lastUpdated });
    expect(await row('ravi')).toMatchObject({ addedBy: ravi.addedBy, lastUpdated });
  });

  it('records restoring as the last update, leaving who added', async () => {
    const context = await withRavi();
    const { admin, url, row, by, tick, ravi } = context;
    const bina = await withBina(context);
    await admin.delete(url).expect(200);
    const restoredAt = tick();

    await bina.post(`${url}/restore`).send({}).expect(200);

    expect(await row('ravi')).toMatchObject({
      addedBy: ravi.addedBy,
      lastUpdated: { at: restoredAt, by: await by('bina') },
    });
  });

  it('records nothing on restoring a User who is not deleted', async () => {
    const { admin, url, row, ravi, tick } = await withRavi();
    tick();

    await admin.post(`${url}/restore`).send({}).expect(200);

    expect(await row('ravi')).toEqual(ravi);
  });

  it('records nothing when a change is refused', async () => {
    const { admin, url, details, row, ravi, tick } = await withRavi();
    tick();

    await admin.put(url).send({ ...details, username: 'meera' }).expect(409);

    expect(await row('ravi')).toEqual(ravi);
  });

  it('show each person’s current name, even once disabled or deleted', async () => {
    const context = await withRavi();
    const { admin, url, row, by, roleId } = context;
    const bina = await withBina(context);
    await bina.put(`${url}/status`).send({ status: 'disabled' }).expect(200);
    const asha = await by('admin');
    const binaId = (await by('bina')).id;
    const rename = (name: string) =>
      admin.put(`/api/users/${binaId}`).send({
        ...{ name, username: 'bina', email: 'bina@example.com' },
        roleId: roleId('Admin'),
      });

    await rename('Bina Rao').expect(200);
    await admin.put(`/api/users/${binaId}/status`).send({ status: 'disabled' }).expect(200);

    expect((await row('ravi')).lastUpdated!.by).toEqual({ id: binaId, name: 'Bina Rao' });

    await admin.delete(`/api/users/${binaId}`).expect(200);

    expect((await row('ravi')).lastUpdated!.by).toEqual({ id: binaId, name: 'Bina Rao' });
    expect((await row('ravi')).addedBy).toEqual(asha);
  });

  it('are blank for Users stored without them, even after the app completes them', async () => {
    const dir = await tempDir();
    await appOn(dir);
    const path = join(dir, 'users.json');
    const rows = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>[];
    // Without names, so that the app saves them again at start.
    const old = rows.map(({ id, createdAt, updatedAt, username, passwordHash, roleId }) => ({
      ...{ id, createdAt, updatedAt, username, passwordHash, roleId },
    }));
    await writeFile(path, JSON.stringify(old));

    const { list } = await setUp(dir);

    expect((await list()).map(({ addedBy, lastUpdated }) => [addedBy, lastUpdated])).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);
  });
});
