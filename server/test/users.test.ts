import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

type Row = Record<string, unknown>;

/** The Doctor details of a User who has none. */
const NO_DETAILS = {
  registrationNo: '',
  speciality: '',
  qualification: '',
  fee: null,
  clinicName: '',
  clinicAddress: '',
  logoVersion: '',
};

/** What a User whom nobody has added or changed shows for both. */
const NO_HISTORY = { addedBy: null, lastUpdated: null };

/** What a User added or changed just now shows for who did it. */
const BY_ASHA = { id: expect.any(String), name: 'Asha Admin' };
const UPDATED = { at: expect.any(String), by: BY_ASHA };

async function signedIn(app: Express, username: string) {
  const agent = request.agent(app);
  await agent.post('/api/session').send({ username, password: PASSWORD }).expect(200);
  return agent;
}

async function setUp(dir?: string) {
  const app = await appOn(dir ?? (await tempDir()));
  const admin = await signedIn(app, 'admin');
  const roles = (await admin.get('/api/roles')).body.roles as { id: string; name: string }[];
  const roleId = (name: string) => roles.find((role) => role.name === name)!.id;
  const list = async () => (await admin.get('/api/users')).body.users as Row[];
  const nurse = {
    name: 'Nisha Rao',
    username: 'nisha',
    email: 'nisha@example.com',
    phone: '555-0140',
    roleId: roleId('Manager'),
    status: 'active',
  };
  const add = (changes: Row = {}) => admin.post('/api/users').send({ ...nurse, ...changes });
  return { app, admin, roleId, list, nurse, add };
}

describe('listing Users', () => {
  it('lists the sample Users with their names and emails, as active', async () => {
    const { list, roleId } = await setUp();

    expect(await list()).toEqual(
      [
        ['Asha Admin', 'admin', 'Admin'],
        ['Nisha Manager', 'manager', 'Manager'],
        ['Dr Meera Shah', 'meera', 'Doctor'],
      ].map(([name, username, role]) => ({
        id: expect.any(String),
        name,
        username,
        email: `${username}@example.com`,
        phone: '',
        roleId: roleId(role!),
        status: 'active',
        deleted: false,
        ...NO_DETAILS,
        ...NO_HISTORY,
        ...(username === 'meera' && { registrationNo: 'SAMPLE-101' }),
      })),
    );
  });

  it('gives sample Users in an existing data folder names and emails, keeping stored ones', async () => {
    const dir = await tempDir();
    await appOn(dir);
    const path = join(dir, 'users.json');
    const rows = JSON.parse(await readFile(path, 'utf8')) as Row[];
    const old = rows.map(({ id, createdAt, updatedAt, username, passwordHash, roleId }) => ({
      ...{ id, createdAt, updatedAt, username, passwordHash, roleId },
      ...(username === 'meera' ? { name: 'Meera S', email: 'ms@example.com' } : {}),
    }));
    await writeFile(path, JSON.stringify(old));

    const { list } = await setUp(dir);

    expect((await list()).map(({ name, email, status }) => [name, email, status])).toEqual([
      ['Asha Admin', 'admin@example.com', 'active'],
      ['Nisha Manager', 'manager@example.com', 'active'],
      ['Meera S', 'ms@example.com', 'active'],
    ]);
  });
});

describe('adding a User', () => {
  it('saves the User, trimmed, and answers with them', async () => {
    const { add, list, nurse } = await setUp();

    const response = await add({ name: '  Nisha Rao ', username: ' nisha ' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      ...{ id: expect.any(String), ...nurse, deleted: false, ...NO_DETAILS },
      ...{ addedBy: BY_ASHA, lastUpdated: UPDATED },
    });
    expect(await list()).toContainEqual(response.body);
  });

  it('makes the User active, with no phone, unless told otherwise', async () => {
    const { add } = await setUp();

    const response = await add({ phone: undefined, status: undefined });

    expect(response.body).toMatchObject({ phone: '', status: 'active' });
  });

  it('lets the new User sign in with the Starting password, with their Role’s rights', async () => {
    const { add, app } = await setUp();
    await add().expect(201);

    const response = await request(app)
      .post('/api/session')
      .send({ username: 'nisha', password: PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body.role.name).toBe('Manager');
    expect(response.body.rights.patients).toEqual(['view', 'add', 'edit']);
  });

  it.each([
    ['name', '  ', 'Enter a name.'],
    ['name', undefined, 'Enter a name.'],
    ['name', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['username', '', 'Enter a username.'],
    ['username', 'ni sha', 'A username cannot contain spaces.'],
    ['username', 'a'.repeat(51), 'Use 50 characters or fewer.'],
    ['email', '', 'Enter an email address.'],
    ['email', 'nisha.example.com', 'Enter a valid email address.'],
    ['email', `${'a'.repeat(250)}@example.com`, 'Use 254 characters or fewer.'],
    ['phone', '5'.repeat(31), 'Use 30 characters or fewer.'],
    ['roleId', '', 'Choose a Role.'],
    ['roleId', undefined, 'Choose a Role.'],
    ['status', 'asleep', 'Choose active or disabled.'],
  ])('refuses the %s %j', async (field, value, message) => {
    const { add, list } = await setUp();

    const response = await add({ [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({ field: `body.${field}`, message });
    expect(await list()).toHaveLength(3);
  });

  it.each([
    [{ username: 'MEERA' }, 'username_taken', 'That username is already used.'],
    [{ email: 'Meera@Example.com' }, 'email_taken', 'That email is already used.'],
  ])('refuses %j, which differs only in capitals', async (changes, code, message) => {
    const { add, list } = await setUp();

    const response = await add(changes);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: { code, message } });
    expect(await list()).toHaveLength(3);
  });

  it('adds one User when the same one is sent twice at once', async () => {
    const { add, list } = await setUp();

    const responses = await Promise.all([add(), add()]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await list()).toHaveLength(4);
  });

  it('refuses a Role that does not exist or is deleted', async () => {
    const { add, admin } = await setUp();
    const { body: role } = await admin.post('/api/roles').send({ name: 'Nurse' });
    await admin.delete(`/api/roles/${role.id}`).expect(200);

    for (const roleId of ['made-up', role.id]) {
      const response = await add({ roleId });

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'role_unavailable',
        message: 'That Role is not available. Choose another.',
      });
    }
  });
});

describe('a User added as disabled', () => {
  const signIn = (app: Express, password: string) =>
    request(app).post('/api/session').send({ username: 'nisha', password });

  it('is told the login is disabled, and only with the correct password', async () => {
    const { add, app } = await setUp();
    await add({ status: 'disabled' }).expect(201);

    const right = await signIn(app, PASSWORD);
    const wrong = await signIn(app, 'wrong');

    expect(right.status).toBe(403);
    expect(right.body).toEqual({
      error: { code: 'login_disabled', message: 'This login is disabled. Ask the admin.' },
    });
    expect(right.get('Set-Cookie')).toBeUndefined();
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('invalid_credentials');
  });
});

describe('disabling and enabling a User', () => {
  async function withNisha() {
    const context = await setUp();
    const { body } = await context.add().expect(201);
    const id = body.id as string;
    const idOf = async (username: string) =>
      (await context.list()).find((user) => user['username'] === username)!['id'] as string;
    const statusOf = async (username: string) =>
      (await context.list()).find((user) => user['username'] === username)!['status'];
    const set = (status: string, userId = id, agent = context.admin) =>
      agent.put(`/api/users/${userId}/status`).send({ status });
    const signIn = (password = PASSWORD) =>
      request(context.app).post('/api/session').send({ username: 'nisha', password });
    return { ...context, id, idOf, statusOf, set, signIn };
  }

  it('saves the status and answers with the User', async () => {
    const { set, statusOf, id } = await withNisha();

    const disabled = await set('disabled');

    expect(disabled.status).toBe(200);
    expect(disabled.body).toMatchObject({ id, username: 'nisha', status: 'disabled' });
    expect(await statusOf('nisha')).toBe('disabled');

    expect((await set('active')).body.status).toBe('active');
    expect(await statusOf('nisha')).toBe('active');
  });

  it('signs the User out on their next action, and enabling does not revive that', async () => {
    const { app, set, signIn } = await withNisha();
    const nisha = await signedIn(app, 'nisha');
    const meera = await signedIn(app, 'meera');

    await set('disabled').expect(200);

    expect((await nisha.get('/api/session')).status).toBe(401);
    await meera.get('/api/session').expect(200);

    await set('active').expect(200);

    expect((await nisha.get('/api/session')).status).toBe(401);
    expect((await signIn()).status).toBe(200);
  });

  it('tells them the login is disabled only with the correct password', async () => {
    const { set, signIn } = await withNisha();

    await set('disabled').expect(200);

    expect((await signIn()).body.error.code).toBe('login_disabled');
    expect((await signIn('wrong')).body.error.code).toBe('invalid_credentials');
  });

  it('leaves no session behind a sign-in made while they are being disabled', async () => {
    const { app, set, signIn } = await withNisha();

    // Disabling is done while the password is still being checked.
    const [response] = await Promise.all([signIn(), set('disabled').expect(200)]);
    await set('active').expect(200);

    const cookie = response.get('Set-Cookie') ?? [];
    await request(app).get('/api/session').set('Cookie', cookie).expect(401);
  });

  it('does not let Admin disable themselves', async () => {
    const { set, idOf, statusOf } = await withNisha();

    const response = await set('disabled', await idOf('admin'));

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'own_status',
      message: 'You cannot disable yourself.',
    });
    expect(await statusOf('admin')).toBe('active');
  });

  it('lets Admin disable another Admin', async () => {
    const { set, roleId, add, statusOf } = await withNisha();
    const ravi = { name: 'Ravi', username: 'ravi', email: 'ravi@example.com' };
    const { body } = await add({ ...ravi, roleId: roleId('Admin') }).expect(201);

    await set('disabled', body.id).expect(200);

    expect(await statusOf('ravi')).toBe('disabled');
  });

  it('keeps one Admin when two disable each other at once', async () => {
    const { app, admin, set, idOf, roleId, add } = await withNisha();
    const ravi = { name: 'Ravi', username: 'ravi', email: 'ravi@example.com' };
    const { body } = await add({ ...ravi, roleId: roleId('Admin') }).expect(201);
    const other = await signedIn(app, 'ravi');
    const adminId = await idOf('admin');

    const responses = await Promise.all([
      set('disabled', body.id, admin),
      set('disabled', adminId, other),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
  });

  it('keeps one Admin when one demotes the other while being disabled by them', async () => {
    for (const demoteFirst of [true, false]) {
      const { app, admin, set, idOf, roleId, add } = await withNisha();
      const ravi = { name: 'Ravi', username: 'ravi', email: 'ravi@example.com' };
      const { body } = await add({ ...ravi, roleId: roleId('Admin') }).expect(201);
      const other = await signedIn(app, 'ravi');
      const demote = () =>
        other.put(`/api/users/${adminId}`).send({
          ...{ name: 'Asha Admin', username: 'admin', email: 'admin@example.com' },
          roleId: roleId('Manager'),
        });
      const disable = () => set('disabled', body.id, admin);
      const adminId = await idOf('admin');

      await Promise.all(demoteFirst ? [demote(), disable()] : [disable(), demote()]);

      const signedInAsRavi = (await other.get('/api/session')).status === 200;
      const adminStillAdmin = (await admin.get('/api/users')).status === 200;
      expect(signedInAsRavi || adminStillAdmin).toBe(true);
    }
  });

  it('keeps their Role from being deleted', async () => {
    const { set, admin, add } = await withNisha();
    const { body: role } = await admin.post('/api/roles').send({ name: 'Nurse' });
    const ravi = { name: 'Ravi', username: 'ravi', email: 'ravi@example.com' };
    const { body } = await add({ ...ravi, roleId: role.id }).expect(201);
    await set('disabled', body.id).expect(200);

    const response = await admin.delete(`/api/roles/${role.id}`);

    expect(response.body.error.code).toBe('role_held');
  });

  it('refuses a status that is neither, and a User that does not exist', async () => {
    const { set } = await withNisha();

    expect((await set('asleep')).status).toBe(400);
    expect((await set('disabled', 'made-up')).status).toBe(404);
  });
});

describe('deleting and restoring a User', () => {
  async function withNisha() {
    const context = await setUp();
    const { body: role } = await context.admin.post('/api/roles').send({ name: 'Nurse' });
    const { body } = await context.add({ roleId: role.id }).expect(201);
    const id = body.id as string;
    const nurseRoleId = role.id as string;
    const idOf = async (username: string) =>
      (await context.list()).find((user) => user['username'] === username)!['id'] as string;
    const stored = async () => (await context.list()).find((user) => user['id'] === id)!;
    const remove = (userId = id, agent = context.admin) => agent.delete(`/api/users/${userId}`);
    const restore = (changes: Row = {}, userId = id) =>
      context.admin.post(`/api/users/${userId}/restore`).send(changes);
    const signIn = (password = PASSWORD) =>
      request(context.app).post('/api/session').send({ username: 'nisha', password });
    const deleteRole = () => context.admin.delete(`/api/roles/${nurseRoleId}`);
    return { ...context, id, nurseRoleId, idOf, stored, remove, restore, signIn, deleteRole };
  }

  it('keeps the record, marked as deleted', async () => {
    const { remove, stored } = await withNisha();
    const before = await stored();

    const response = await remove();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...before, deleted: true, lastUpdated: UPDATED });
    expect(await stored()).toEqual(response.body);
  });

  it('signs the User out, and gives them the wrong username or password message', async () => {
    const { app, remove, restore, signIn } = await withNisha();
    const nisha = await signedIn(app, 'nisha');

    await remove().expect(200);

    expect((await nisha.get('/api/session')).status).toBe(401);
    const right = await signIn();
    expect(right.status).toBe(401);
    expect(right.body).toEqual((await signIn('wrong')).body);
    expect(right.body.error.code).toBe('invalid_credentials');

    await restore().expect(200);

    expect((await nisha.get('/api/session')).status).toBe(401);
  });

  it('leaves no session behind a sign-in made while they are being deleted', async () => {
    const { app, remove, restore, signIn } = await withNisha();

    // Deleting is done while the password is still being checked.
    const [response] = await Promise.all([signIn(), remove().expect(200)]);
    await restore().expect(200);

    expect(response.status).toBe(401);
    const cookie = response.get('Set-Cookie') ?? [];
    expect((await request(app).get('/api/session').set('Cookie', cookie)).status).toBe(401);
  });

  it('does not let Admin delete themselves', async () => {
    const { remove, idOf, list } = await withNisha();

    const response = await remove(await idOf('admin'));

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'own_delete',
      message: 'You cannot delete yourself.',
    });
    expect((await list()).filter((user) => user['deleted'])).toEqual([]);
  });

  it('lets Admin delete another Admin, and keeps one when two delete each other', async () => {
    const { app, remove, idOf, roleId, add, admin } = await withNisha();
    const ravi = { name: 'Ravi', username: 'ravi', email: 'ravi@example.com' };
    const { body } = await add({ ...ravi, roleId: roleId('Admin') }).expect(201);
    const other = await signedIn(app, 'ravi');
    const adminId = await idOf('admin');

    const responses = await Promise.all([remove(body.id, admin), remove(adminId, other)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
  });

  it('cannot be edited, disabled or deleted again while deleted', async () => {
    const { admin, id, remove, stored, nurse } = await withNisha();
    await remove().expect(200);
    const before = await stored();
    // The status is not edited, and undefined is not sent.
    const details = { ...nurse, status: undefined };

    expect((await remove()).status).toBe(404);
    expect((await admin.put(`/api/users/${id}`).send(details)).status).toBe(404);
    const disable = admin.put(`/api/users/${id}/status`).send({ status: 'disabled' });
    expect((await disable).status).toBe(404);
    expect(await stored()).toEqual(before);
  });

  it('restores their details, password and status', async () => {
    const { admin, id, remove, restore, stored, signIn } = await withNisha();
    await admin.put(`/api/users/${id}/status`).send({ status: 'disabled' }).expect(200);
    const before = await stored();
    await remove().expect(200);

    const response = await restore();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...before, lastUpdated: UPDATED });
    expect((await signIn()).body.error.code).toBe('login_disabled');
  });

  it('does not stop their Role being deleted, and then needs a new one to restore', async () => {
    const { remove, restore, stored, signIn, deleteRole, roleId, nurseRoleId } = await withNisha();
    await remove().expect(200);
    await deleteRole().expect(200);

    const without = await restore();
    expect(without.status).toBe(409);
    expect(without.body.error).toEqual({
      code: 'role_needed',
      message: 'Their Role has been deleted. Choose a new one.',
    });
    expect((await restore({ roleId: nurseRoleId })).body.error.code).toBe('role_unavailable');
    expect(await stored()).toMatchObject({ deleted: true, roleId: nurseRoleId });

    const response = await restore({ roleId: roleId('Manager') });

    expect(response.body).toMatchObject({ deleted: false, roleId: roleId('Manager') });
    expect((await signIn()).status).toBe(200);
  });

  it('needs a registration no. to restore as a Doctor someone without one', async () => {
    const { remove, restore, deleteRole, roleId } = await withNisha();
    await remove().expect(200);
    await deleteRole().expect(200);

    const without = await restore({ roleId: roleId('Doctor') });
    expect(without.body.error.code).toBe('registration_required');

    const response = await restore({ roleId: roleId('Doctor'), registrationNo: ' MH-7 ' });

    expect(response.body).toMatchObject({ deleted: false, registrationNo: 'MH-7' });
  });

  it('keeps their Role if it is not deleted, and leaves a User not deleted as they are', async () => {
    const { remove, restore, roleId, nurseRoleId } = await withNisha();
    const manager = { roleId: roleId('Manager') };

    expect((await restore(manager)).body).toMatchObject({ roleId: nurseRoleId });
    await remove().expect(200);
    expect((await restore(manager)).body).toMatchObject({ roleId: nurseRoleId });
    expect((await restore({}, 'made-up')).status).toBe(404);
  });

  it.each([
    [{ username: 'NISHA' }, 'username_deleted', 'A deleted User has that username.'],
    [{ email: 'Nisha@Example.com' }, 'email_deleted', 'A deleted User has that email.'],
  ])('keeps %j taken', async (taken, code, message) => {
    const { admin, add, remove, list, idOf, nurse } = await withNisha();
    await remove().expect(200);
    const other = { username: 'ravi', email: 'ravi@example.com', ...taken };
    // The status is not edited, and undefined is not sent.
    const details = { ...nurse, status: undefined };

    const added = await add(other);
    const edited = await admin
      .put(`/api/users/${await idOf('meera')}`)
      .send({ ...details, ...other });

    for (const response of [added, edited]) {
      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({ code, message });
    }
    expect(await list()).toHaveLength(4);
  });
});

describe('editing a User', () => {
  async function withNisha(dir?: string) {
    const context = await setUp(dir);
    const { body } = await context.add().expect(201);
    const id = body.id as string;
    const { status, ...details } = context.nurse;
    const edit = (changes: Row = {}, userId = id) =>
      context.admin.put(`/api/users/${userId}`).send({ ...details, ...changes });
    const idOf = async (username: string) =>
      (await context.list()).find((user) => user['username'] === username)!['id'] as string;
    return { ...context, id, status, details, edit, idOf };
  }

  it('saves every field, trimmed, and answers with the User', async () => {
    const { edit, list, id, roleId } = await withNisha();
    const changes = {
      name: 'Nisha Shah',
      username: 'nshah',
      email: 'nshah@example.com',
      phone: '555-0199',
      roleId: roleId('Doctor'),
    };
    const registrationNo = 'MH-7';

    const response = await edit({ ...changes, registrationNo, name: ' Nisha Shah ' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...{ id, ...changes, status: 'active', deleted: false },
      ...{ ...NO_DETAILS, registrationNo },
      ...{ addedBy: BY_ASHA, lastUpdated: UPDATED },
    });
    expect(await list()).toContainEqual(response.body);
  });

  it('lets the User sign in with the new username and the same password', async () => {
    const { edit, app } = await withNisha();

    await edit({ username: 'nshah' }).expect(200);

    const signIn = (username: string) =>
      request(app).post('/api/session').send({ username, password: PASSWORD });
    expect((await signIn('nshah')).status).toBe(200);
    expect((await signIn('nisha')).status).toBe(401);
  });

  it('leaves a disabled User disabled', async () => {
    const { add, edit } = await withNisha();
    const ravi = { name: 'Ravi', username: 'ravi', email: 'ravi@example.com' };
    const { body } = await add({ ...ravi, status: 'disabled' }).expect(201);

    const response = await edit(ravi, body.id);

    expect(response.body.status).toBe('disabled');
  });

  it('accepts a User’s own username and email in other capitals', async () => {
    const { edit } = await withNisha();

    const response = await edit({ username: 'Nisha', email: 'Nisha@Example.com' });

    expect(response.status).toBe(200);
  });

  it.each([
    ['name', '  ', 'Enter a name.'],
    ['username', 'ni sha', 'A username cannot contain spaces.'],
    ['email', 'nisha.example.com', 'Enter a valid email address.'],
    ['phone', '5'.repeat(31), 'Use 30 characters or fewer.'],
    ['roleId', '', 'Choose a Role.'],
  ])('refuses the %s %j', async (field, value, message) => {
    const { edit, list } = await withNisha();
    const before = await list();

    const response = await edit({ [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({ field: `body.${field}`, message });
    expect(await list()).toEqual(before);
  });

  it.each([
    [{ username: 'MEERA' }, 'username_taken'],
    [{ email: 'Meera@Example.com' }, 'email_taken'],
    [{ roleId: 'made-up' }, 'role_unavailable'],
  ])('refuses %j, saving nothing', async (changes, code) => {
    const { edit, list } = await withNisha();
    const before = await list();

    const response = await edit({ name: 'Changed', ...changes });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe(code);
    expect(await list()).toEqual(before);
  });

  it('answers 404 for a User that does not exist', async () => {
    const { edit } = await withNisha();

    const response = await edit({}, 'made-up');

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({ code: 'not_found', message: 'That User was not found.' });
  });

  it('applies a Role change on the User’s next action', async () => {
    const { edit, app, roleId } = await withNisha();
    const nisha = await signedIn(app, 'nisha');
    await nisha.get('/api/users').expect(403);

    await edit({ roleId: roleId('Admin') }).expect(200);

    await nisha.get('/api/users').expect(200);
    expect((await nisha.get('/api/session')).body.role.name).toBe('Admin');
  });

  it('stops Admin changing their own Role', async () => {
    const { edit, idOf, list, roleId } = await withNisha();
    const admin = { name: 'Asha', username: 'admin', email: 'admin@example.com' };
    const before = await list();

    const response = await edit({ ...admin, roleId: roleId('Manager') }, await idOf('admin'));

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'own_role',
      message: 'You cannot change your own Role.',
    });
    expect(await list()).toEqual(before);
  });

  it('lets Admin edit their own other details, and stay signed in', async () => {
    const { edit, idOf, admin, roleId } = await withNisha();
    const changes = {
      name: 'Asha Rao',
      username: 'asha',
      email: 'asha@example.com',
      roleId: roleId('Admin'),
    };

    await edit(changes, await idOf('admin')).expect(200);

    expect((await admin.get('/api/session')).body.username).toBe('asha');
    const again = await edit({ ...changes, roleId: roleId('Manager') }, await idOf('asha'));
    expect(again.body.error.code).toBe('own_role');
  });

  it('lets Admin change another Admin’s Role', async () => {
    const { edit, roleId } = await withNisha();
    await edit({ roleId: roleId('Admin') }).expect(200);

    const response = await edit({ roleId: roleId('Manager') });

    expect(response.status).toBe(200);
    expect(response.body.roleId).toBe(roleId('Manager'));
  });
});

describe('Doctor details', () => {
  const DETAILS = {
    registrationNo: 'MH-2041',
    speciality: 'Paediatrics',
    qualification: 'MBBS, MD',
    fee: 600,
    clinicName: 'Rao Child Clinic',
    clinicAddress: '12 MG Road, Pune',
  };
  async function withDoctor() {
    const context = await setUp();
    const doctor = { ...context.nurse, ...DETAILS, roleId: context.roleId('Doctor') };
    const { body } = await context.add(doctor).expect(201);
    // The status is not edited, and undefined is not sent.
    const details = { ...doctor, status: undefined };
    const edit = (changes: Row = {}) =>
      context.admin.put(`/api/users/${body.id}`).send({ ...details, ...changes });
    const stored = async () => (await context.list()).find((user) => user['id'] === body.id)!;
    return { ...context, doctor, added: body as Row, edit, stored };
  }

  it('saves them, trimmed, and lists them', async () => {
    const { added, stored, edit } = await withDoctor();
    expect(added).toMatchObject(DETAILS);
    expect(await stored()).toEqual(added);

    const response = await edit({ speciality: '  Cardiology ', fee: ' 750.50 ' });

    expect(response.body).toMatchObject({ speciality: 'Cardiology', fee: 750.5 });
  });

  it('needs only the registration no.', async () => {
    const { add, roleId } = await setUp();

    const response = await add({ roleId: roleId('Doctor'), registrationNo: ' MH-1 ' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ ...NO_DETAILS, registrationNo: 'MH-1' });
  });

  it.each([undefined, '  '])('refuses a Doctor with the registration no. %j', async (value) => {
    const { add, edit, list } = await withDoctor();
    const before = await list();
    const other = { username: 'ravi', email: 'ravi@example.com', roleId: before[2]!['roleId'] };

    for (const response of [
      await add({ ...other, registrationNo: value }),
      await edit({ registrationNo: value }),
    ]) {
      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'registration_required',
        message: 'Enter a registration no.',
      });
    }
    expect(await list()).toEqual(before);
  });

  it.each([0, '0', '', null])('accepts the fee %j', async (fee) => {
    const { edit } = await withDoctor();

    const response = await edit({ fee });

    expect(response.status).toBe(200);
    expect(response.body.fee).toBe(fee === '' || fee === null ? null : 0);
  });

  it.each([-1, '-1', 'free', '1e3', '9'.repeat(400), true, 1e-7, 12345678901, '0.00000001'])('refuses the fee %j', async (fee) => {
    const { edit, stored } = await withDoctor();

    const response = await edit({ fee });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({
      field: 'body.fee',
      message: 'Enter a fee of zero or more, such as 500 or 499.50.',
    });
    expect((await stored())['fee']).toBe(600);
  });

  it.each([
    ['registrationNo', 50],
    ['speciality', 100],
    ['qualification', 100],
    ['clinicName', 100],
    ['clinicAddress', 300],
  ])('limits the %s to %i characters', async (field, length) => {
    const { edit } = await withDoctor();
    await edit({ [field]: 'a'.repeat(length) }).expect(200);

    const response = await edit({ [field]: 'a'.repeat(length + 1) });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({
      field: `body.${field}`,
      message: `Use ${length} characters or fewer.`,
    });
  });

  it('follows the built-in Doctor Role when it is renamed', async () => {
    const { admin, edit, roleId } = await withDoctor();
    await admin.patch(`/api/roles/${roleId('Doctor')}`).send({ name: 'Physician' }).expect(200);

    const response = await edit({ registrationNo: '' });

    expect(response.body.error.code).toBe('registration_required');
  });

  it('keeps them, unchanged and not required, while the Role is another', async () => {
    const { edit, stored, roleId } = await withDoctor();
    const manager = roleId('Manager');

    await edit({ roleId: manager, registrationNo: undefined, fee: undefined }).expect(200);
    await edit({ roleId: manager, registrationNo: '', speciality: 'Other' }).expect(200);

    expect(await stored()).toMatchObject({ ...DETAILS, roleId: manager });
  });

  it('does not save them for a User who is not a Doctor', async () => {
    const { add } = await setUp();

    const response = await add(DETAILS);

    expect(response.body).toMatchObject(NO_DETAILS);
  });

  it('gives meera a sample registration no.', async () => {
    const { list } = await setUp();

    expect((await list())[2]).toMatchObject({ ...NO_DETAILS, registrationNo: 'SAMPLE-101' });
  });
});

describe('who may use Users', () => {
  it.each(['manager', 'meera'])('refuses %s', async (username) => {
    const { app, list, nurse } = await setUp();
    const agent = await signedIn(app, username);

    for (const response of [
      await agent.get('/api/users'),
      await agent.post('/api/users').send(nurse),
      await agent.put('/api/users/made-up').send(nurse),
      await agent.put('/api/users/made-up/status').send({ status: 'disabled' }),
      await agent.delete('/api/users/made-up'),
      await agent.post('/api/users/made-up/restore').send({}),
    ]) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('forbidden');
    }
    expect(await list()).toHaveLength(3);
  });

  it('refuses a request without a session', async () => {
    const { app, nurse } = await setUp();

    await request(app).get('/api/users').expect(401);
    await request(app).post('/api/users').send(nurse).expect(401);
    await request(app).put('/api/users/made-up').send(nurse).expect(401);
    await request(app).put('/api/users/made-up/status').send({ status: 'disabled' }).expect(401);
    await request(app).delete('/api/users/made-up').expect(401);
    await request(app).post('/api/users/made-up/restore').send({}).expect(401);
  });
});
