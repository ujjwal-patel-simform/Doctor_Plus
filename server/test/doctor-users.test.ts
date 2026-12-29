import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

interface Row {
  id: string;
  username: string;
  name: string;
  addedBy: { id: string; name: string } | null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function signedIn(app: Express, username: string) {
  const agent = request.agent(app);
  await agent.post('/api/session').send({ username, password: PASSWORD }).expect(200);
  return agent;
}

/** The sample Users: an Admin, a Manager (`manager`) and a Doctor (`meera`). */
async function setUp() {
  const app = await appOn(await tempDir());
  const admin = await signedIn(app, 'admin');
  const meera = await signedIn(app, 'meera');
  const list = async (agent = admin) => (await agent.get('/api/users')).body.users as Row[];
  const idOf = async (username: string) =>
    (await list()).find((user) => user.username === username)!.id;
  const roles = (await admin.get('/api/roles')).body.roles as { id: string; name: string }[];
  const roleId = (name: string) => roles.find((role) => role.name === name)!.id;
  const person = (username: string, role = 'Manager') => ({
    name: `${username} Rao`,
    username,
    email: `${username}@example.com`,
    phone: '',
    roleId: roleId(role),
    ...(role === 'Doctor' && { registrationNo: 'MH-7' }),
  });
  return { app, admin, meera, list, idOf, roleId, person };
}

type Context = Awaited<ReturnType<typeof setUp>>;

const usernames = (rows: Row[]) => rows.map((user) => user.username).sort();

/** Deletes the built-in Manager Role, which no User may then hold. */
async function deleteManagerRole({ admin, idOf, roleId }: Context) {
  await admin.delete(`/api/users/${await idOf('manager')}`).expect(200);
  await admin.delete(`/api/roles/${roleId('Manager')}`).expect(200);
}

describe('what a Doctor sees of Users', () => {
  it('is given the Users rights, and still not the Roles page or its routes', async () => {
    const { meera } = await setUp();

    const { rights } = (await meera.get('/api/session').expect(200)).body;

    expect(rights.users).toEqual(['view', 'add', 'edit', 'delete']);
    expect(rights.roles).toEqual([]);
    expect(rights['clinic-setup']).toEqual([]);
    await meera.get('/api/roles').expect(403);
    await meera.post('/api/roles').send({ name: 'Nurse' }).expect(403);
  });

  it('lists only Managers, deleted ones included, while Admin lists everyone', async () => {
    const { admin, meera, list, idOf, person } = await setUp();
    await admin.post('/api/users').send(person('gita')).expect(201);
    await admin.delete(`/api/users/${await idOf('gita')}`).expect(200);

    expect(usernames(await list(meera))).toEqual(['gita', 'manager']);
    expect(usernames(await list())).toEqual(['admin', 'gita', 'manager', 'meera']);
  });

  it('is the same for every Doctor', async () => {
    const { app, admin, meera, list, person } = await setUp();
    await admin.post('/api/users').send(person('ravi', 'Doctor')).expect(201);
    const ravi = await signedIn(app, 'ravi');

    await ravi.post('/api/users').send(person('gita')).expect(201);

    expect(usernames(await list(ravi))).toEqual(['gita', 'manager']);
    expect(await list(meera)).toEqual(await list(ravi));
  });

  it('goes by the built-in Roles, whatever they are called', async () => {
    const { admin, meera, list, roleId, person } = await setUp();
    await admin.patch(`/api/roles/${roleId('Manager')}`).send({ name: 'Front desk' }).expect(200);
    await admin.patch(`/api/roles/${roleId('Doctor')}`).send({ name: 'Physician' }).expect(200);
    const lookalike = (await admin.post('/api/roles').send({ name: 'Manager' }).expect(201)).body;
    await admin
      .post('/api/users')
      .send({ ...person('lata'), roleId: lookalike.id })
      .expect(201);

    expect(usernames(await list(meera))).toEqual(['manager']);
    await meera.post('/api/users').send(person('gita')).expect(201);
  });

  it('follows the User’s current Role', async () => {
    const { admin, meera, list, idOf, person } = await setUp();
    const url = `/api/users/${await idOf('manager')}`;
    const { roleId, ...details } = person('manager', 'Admin');

    await admin.put(url).send({ ...details, roleId }).expect(200);
    expect(await list(meera)).toEqual([]);

    await admin.put(url).send(person('manager')).expect(200);
    expect(usernames(await list(meera))).toEqual(['manager']);
  });

  it('is given the name and state of every Role to choose from', async () => {
    const context = await setUp();
    const { admin, meera, roleId } = context;
    await deleteManagerRole(context);

    for (const agent of [admin, meera]) {
      const { roles } = (await agent.get('/api/users/roles').expect(200)).body;
      expect(roles).toContainEqual({
        ...{ id: roleId('Manager'), name: 'Manager' },
        ...{ builtIn: 'manager', deleted: true },
      });
      expect(roles).toHaveLength(3);
    }
  });

  it('gives nothing about Users to a Manager', async () => {
    const { app } = await setUp();
    const manager = await signedIn(app, 'manager');

    await manager.get('/api/users').expect(403);
    await manager.get('/api/users/roles').expect(403);
  });
});

describe('a Doctor adding a User', () => {
  it('adds a Manager, who can sign in with the Starting password', async () => {
    const { app, meera, idOf, person } = await setUp();

    const response = await meera.post('/api/users').send(person('gita')).expect(201);

    expect(response.body.addedBy).toEqual({ id: await idOf('meera'), name: 'Dr Meera Shah' });
    await signedIn(app, 'gita');
  });

  it.each(['Admin', 'Doctor', 'a custom Role'])('is refused %s', async (role) => {
    const { admin, meera, list, person } = await setUp();
    const custom = (await admin.post('/api/roles').send({ name: 'Nurse' }).expect(201)).body;
    const body =
      role === 'a custom Role' ? { ...person('gita'), roleId: custom.id } : person('gita', role);

    const response = await meera.post('/api/users').send(body).expect(409);

    expect(response.body.error).toEqual({
      code: 'role_not_allowed',
      message: 'You can only add a Manager.',
    });
    expect(usernames(await list())).not.toContain('gita');
  });

  it('is told to ask the Admin while the Manager Role is deleted', async () => {
    const context = await setUp();
    await deleteManagerRole(context);

    const response = await context.meera.post('/api/users').send(context.person('gita'));

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'manager_deleted',
      message: 'The Manager Role has been deleted. Ask the Admin.',
    });
  });

  it.each([
    ['username', 'username_deleted_ask_admin', 'A deleted User has that username. Ask the Admin.'],
    ['email', 'email_deleted_ask_admin', 'A deleted User has that email. Ask the Admin.'],
  ])('is told only to ask the Admin about a deleted User’s %s', async (field, code, message) => {
    const { admin, meera, idOf, person } = await setUp();
    await admin.delete(`/api/users/${await idOf('manager')}`).expect(200);
    const body = { ...person('gita'), [field]: person('manager')[field as 'username' | 'email'] };

    const response = await meera.post('/api/users').send(body).expect(409);

    expect(response.body).toEqual({ error: { code, message } });
  });
});

describe('a Doctor and one User', () => {
  const routes: [string, (agent: Context['admin'], url: string) => request.Test][] = [
    ['an edit', (agent, url) => agent.put(url).send(EDIT)],
    ['disabling', (agent, url) => agent.put(`${url}/status`).send({ status: 'disabled' })],
    ['deleting', (agent, url) => agent.delete(url)],
    ['restoring', (agent, url) => agent.post(`${url}/restore`).send({})],
    [
      'a logo upload',
      (agent, url) =>
        agent.put(`${url}/logo`).set('Content-Type', 'application/octet-stream').send(PNG),
    ],
    ['a logo removal', (agent, url) => agent.delete(`${url}/logo`)],
  ];
  const EDIT = { name: 'X', username: 'x', email: 'x@example.com', roleId: 'any' };

  it.each(routes)('answers not found for %s of a User they cannot see', async (_name, send) => {
    const { meera, idOf, list } = await setUp();
    const before = await list();

    for (const username of ['admin', 'meera']) {
      const response = await send(meera, `/api/users/${await idOf(username)}`);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('not_found');
    }
    expect(await list()).toEqual(before);
  });

  it.each(routes)('refuses %s of a Manager as forbidden', async (_name, send) => {
    const { meera, idOf, list } = await setUp();
    const url = `/api/users/${await idOf('manager')}`;
    const before = await list();

    const response = await send(meera, url);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden');
    expect(await list()).toEqual(before);
  });

  it.each(routes)('refuses %s of a deleted Manager as forbidden', async (_name, send) => {
    const { admin, meera, idOf } = await setUp();
    const url = `/api/users/${await idOf('manager')}`;
    await admin.delete(url).expect(200);

    await send(meera, url).expect(403);
  });

  it('cannot read the logo of a User they cannot see', async () => {
    const { admin, meera, idOf } = await setUp();
    const url = `/api/users/${await idOf('meera')}/logo`;
    await admin.put(url).set('Content-Type', 'application/octet-stream').send(PNG).expect(200);

    await admin.get(url).expect(200);
    await meera.get(url).expect(404);
  });

  it('can read a Manager’s logo', async () => {
    const { admin, meera, roleId, person } = await setUp();
    // Only a Doctor is given a logo, and it stays if the Role changes.
    const added = await admin.post('/api/users').send(person('gita', 'Doctor')).expect(201);
    const url = `/api/users/${added.body.id}`;
    await admin.put(`${url}/logo`).set('Content-Type', 'application/octet-stream').send(PNG);
    await admin.put(url).send({ ...person('gita'), roleId: roleId('Manager') }).expect(200);

    await meera.get(`${url}/logo`).expect(200);
  });
});
