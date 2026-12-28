import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

const ALL = ['view', 'add', 'edit', 'delete'];
const VIEW = ['view'];

const ADMIN_ONLY = { users: [], roles: [], 'clinic-setup': [] };

const ADMIN_RIGHTS = {
  dashboard: VIEW,
  'todays-queue': [],
  patients: [],
  prescriptions: [],
  receipts: [],
  'patient-reports': [],
  'all-records': VIEW,
  'medicine-master': [],
  'disease-master': [],
  'report-master': [],
  users: ALL,
  roles: ALL,
  'clinic-setup': ALL,
};

const DOCTOR_RIGHTS = {
  dashboard: VIEW,
  'todays-queue': ALL,
  patients: ALL,
  prescriptions: ALL,
  receipts: VIEW,
  'patient-reports': ALL,
  'all-records': VIEW,
  'medicine-master': ALL,
  'disease-master': ALL,
  'report-master': ALL,
  ...ADMIN_ONLY,
};

const MANAGER_RIGHTS = {
  dashboard: VIEW,
  'todays-queue': ALL,
  patients: ['view', 'add', 'edit'],
  prescriptions: VIEW,
  receipts: ['view', 'edit'],
  'patient-reports': ['view', 'add', 'edit'],
  'all-records': [],
  'medicine-master': [],
  'disease-master': [],
  'report-master': [],
  ...ADMIN_ONLY,
};

async function signedIn(app: Express, username: string) {
  const agent = request.agent(app);
  const response = await agent.post('/api/session').send({ username, password: PASSWORD });
  return { agent, response };
}

describe('the session', () => {
  it.each([
    ['admin', 'admin', 'Admin', ADMIN_RIGHTS],
    ['manager', 'manager', 'Manager', MANAGER_RIGHTS],
    ['meera', 'doctor', 'Doctor', DOCTOR_RIGHTS],
  ])('gives %s their Role and its starting rights', async (username, builtIn, name, rights) => {
    const { agent, response } = await signedIn(await appOn(await tempDir()), username);

    const expected = { username, role: { id: expect.any(String), builtIn, name }, rights };
    expect(response.body).toEqual(expected);
    expect((await agent.get('/api/session')).body).toEqual(expected);
  });
});

type Row = Record<string, unknown>;

/** No route changes Roles or a User's Role yet, so tests edit the data folder. */
async function edit(dir: string, table: 'users' | 'roles', change: (row: Row) => Row) {
  const path = join(dir, `${table}.json`);
  const rows = JSON.parse(await readFile(path, 'utf8')) as Row[];
  await writeFile(path, JSON.stringify(rows.map(change)));
}

const sessionOf = async (app: Express, username: string) =>
  (await signedIn(app, username)).response.body;

const rolesOf = async (app: Express) =>
  (await (await signedIn(app, 'admin')).agent.get('/api/roles')).body.roles as Row[];

describe('built-in Roles', () => {
  it('are created at start in production too', async () => {
    const dir = await tempDir();
    await appOn(dir, { production: true });

    const stored = JSON.parse(await readFile(join(dir, 'roles.json'), 'utf8')) as Row[];
    expect(stored.map((role) => role['name'])).toEqual(['Admin', 'Doctor', 'Manager']);
  });

  it('are not added again, reset or renamed back at the next start', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'roles', (role) =>
      role['builtIn'] === 'manager'
        ? { ...role, name: 'Front desk', ticks: { patients: ['view'] } }
        : role,
    );

    const app = await appOn(dir);

    expect((await rolesOf(app)).map((role) => role['name'])).toEqual([
      'Admin',
      'Doctor',
      'Front desk',
    ]);
    expect((await sessionOf(app, 'manager')).rights.patients).toEqual(['view']);
  });
});

describe('a sample User stored without a Role', () => {
  const withoutRole = (row: Row) => ({ ...row, roleId: undefined });

  it('is given it at the next start', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'users', withoutRole);

    const app = await appOn(dir);

    expect((await sessionOf(app, 'meera')).role.name).toBe('Doctor');
    expect((await sessionOf(app, 'admin')).role.name).toBe('Admin');
  });

  it('has no rights, and stays so in production', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'users', withoutRole);

    const session = await sessionOf(await appOn(dir, { production: true }), 'admin');

    expect(session.role).toBeNull();
    expect(Object.values(session.rights).flat()).toEqual([]);
  });
});

describe('the fixed rules', () => {
  const everything = Object.fromEntries(Object.keys(ADMIN_RIGHTS).map((area) => [area, ALL]));

  it('hold whatever is ticked', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'roles', (role) => ({ ...role, ticks: everything }));
    const app = await appOn(dir);

    expect((await sessionOf(app, 'admin')).rights).toEqual(ADMIN_RIGHTS);
    const manager = (await sessionOf(app, 'manager')).rights;
    expect(manager.prescriptions).toEqual(VIEW);
    expect([manager.users, manager.roles, manager['clinic-setup']]).toEqual([[], [], []]);
  });

  it('keep prescription writing with a renamed Doctor', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'roles', (role) =>
      role['builtIn'] === 'doctor' ? { ...role, name: 'Consultant' } : role,
    );

    const session = await sessionOf(await appOn(dir), 'meera');

    expect(session.role.name).toBe('Consultant');
    expect(session.rights.prescriptions).toEqual(ALL);
  });

  it('include View with any other tick', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'roles', (role) => ({ ...role, ticks: { patients: ['edit'] } }));

    const session = await sessionOf(await appOn(dir), 'manager');

    expect(session.rights.patients).toEqual(['view', 'edit']);
  });

  it('give a non-Doctor nothing for a prescription tick that is not allowed', async () => {
    const dir = await tempDir();
    await appOn(dir);
    await edit(dir, 'roles', (role) => ({ ...role, ticks: { prescriptions: ['add'] } }));

    const session = await sessionOf(await appOn(dir), 'manager');

    expect(session.rights.prescriptions).toEqual([]);
  });

  it('apply a change of rights to a User who is already signed in', async () => {
    const dir = await tempDir();
    const app = await appOn(dir);
    const { agent } = await signedIn(app, 'manager');

    await edit(dir, 'roles', (role) => ({ ...role, ticks: {} }));

    expect((await agent.get('/api/session')).body.rights.patients).toEqual([]);
  });
});

describe('GET /api/roles', () => {
  it('lists every Role with the ticks in force', async () => {
    const roles = await rolesOf(await appOn(await tempDir()));

    const role = (builtIn: string, name: string, rights: object) => ({
      id: expect.any(String),
      builtIn,
      name,
      deleted: false,
      rights,
    });
    expect(roles).toEqual([
      role('admin', 'Admin', ADMIN_RIGHTS),
      role('doctor', 'Doctor', DOCTOR_RIGHTS),
      role('manager', 'Manager', MANAGER_RIGHTS),
    ]);
  });

  it('needs a session', async () => {
    const response = await request(await appOn(await tempDir())).get('/api/roles');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthenticated');
  });

  it.each(['manager', 'meera'])('refuses %s', async (username) => {
    const { agent } = await signedIn(await appOn(await tempDir()), username);

    const response = await agent.get('/api/roles');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden');
  });
});

describe('PUT /api/roles/:roleId/rights/:module', () => {
  async function setUp() {
    const dir = await tempDir();
    const app = await appOn(dir);
    const { agent } = await signedIn(app, 'admin');
    const roles = (await agent.get('/api/roles')).body.roles as { id: string; builtIn: string }[];
    const idOf = (builtIn: string) => roles.find((role) => role.builtIn === builtIn)!.id;
    const set = (builtIn: string, module: string, actions: string[]) =>
      agent.put(`/api/roles/${idOf(builtIn)}/rights/${module}`).send({ actions });
    return { dir, app, agent, idOf, set };
  }

  it('replaces the four actions of one Role and Module, and answers with the Role', async () => {
    const { app, idOf, set } = await setUp();

    const response = await set('manager', 'patients', ['view', 'delete']);

    expect(response.status).toBe(200);
    const rights = { ...MANAGER_RIGHTS, patients: ['view', 'delete'] };
    expect(response.body).toEqual({
      id: idOf('manager'),
      builtIn: 'manager',
      name: 'Manager',
      deleted: false,
      rights,
    });
    expect((await sessionOf(app, 'manager')).rights).toEqual(rights);
  });

  it.each(['add', 'edit', 'delete'])('ticks View with %s', async (action) => {
    const { set } = await setUp();

    const response = await set('manager', 'all-records', [action]);

    expect(response.body.rights['all-records']).toEqual(['view', action]);
  });

  it('clears the row when View is unticked', async () => {
    const { set } = await setUp();

    const response = await set('manager', 'patients', ['add', 'edit']);

    expect(response.body.rights.patients).toEqual([]);
  });

  it.each(['add', 'edit', 'delete'])(
    'refuses %s on Prescriptions for a Role that is not Doctor',
    async (action) => {
      const { app, set } = await setUp();

      const response = await set('manager', 'prescriptions', ['view', action]);

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('prescriptions_doctor_only');
      expect((await sessionOf(app, 'manager')).rights.prescriptions).toEqual(VIEW);
    },
  );

  it('lets the Doctor Role change its prescription rights, and others their View', async () => {
    const { set } = await setUp();

    expect((await set('doctor', 'prescriptions', ['view', 'add'])).status).toBe(200);
    expect((await set('manager', 'prescriptions', [])).body.rights.prescriptions).toEqual([]);
  });

  it("refuses to change Admin's rights", async () => {
    const { app, set } = await setUp();

    const response = await set('admin', 'patients', ['view']);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('admin_rights_fixed');
    expect((await sessionOf(app, 'admin')).rights).toEqual(ADMIN_RIGHTS);
  });

  it('answers 404 for a Role that does not exist or is deleted', async () => {
    const { dir, idOf, set, agent } = await setUp();

    const unknown = await agent.put('/api/roles/nobody/rights/patients').send({ actions: [] });
    await edit(dir, 'roles', (role) => ({ ...role, deleted: role['id'] === idOf('manager') }));
    const deleted = await set('manager', 'patients', []);

    for (const response of [unknown, deleted]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('not_found');
    }
  });

  it.each([
    ['users', { actions: [] }],
    ['patients', { actions: ['approve'] }],
    ['patients', { actions: 'view' }],
    ['patients', {}],
    ['patients', { actions: [], name: 'x' }],
  ])('refuses input that is not valid: %s %j', async (module, body) => {
    const { agent, idOf } = await setUp();

    const response = await agent.put(`/api/roles/${idOf('manager')}/rights/${module}`).send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_request');
  });

  it('needs a session', async () => {
    const { app, idOf } = await setUp();

    const response = await request(app)
      .put(`/api/roles/${idOf('manager')}/rights/patients`)
      .send({ actions: [] });

    expect(response.status).toBe(401);
  });

  it.each(['manager', 'meera'])('refuses %s', async (username) => {
    const { app, idOf } = await setUp();
    const { agent } = await signedIn(app, username);

    const response = await agent
      .put(`/api/roles/${idOf('manager')}/rights/receipts`)
      .send({ actions: [] });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden');
    expect((await sessionOf(app, 'manager')).rights).toEqual(MANAGER_RIGHTS);
  });

  it("shows the change in an already signed-in User's session, and after a restart", async () => {
    const { dir, app, set } = await setUp();
    const { agent } = await signedIn(app, 'manager');

    await set('manager', 'receipts', []);

    expect((await agent.get('/api/session')).body.rights.receipts).toEqual([]);
    expect((await sessionOf(await appOn(dir), 'manager')).rights.receipts).toEqual([]);
  });
});
