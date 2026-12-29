import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

const URL = '/api/diseases';
const ASTHMA = { name: 'Asthma', category: 'Respiratory' };

async function signedIn(app: Express, username = 'meera') {
  const agent = request.agent(app);
  await agent.post('/api/session').send({ username, password: PASSWORD });
  return agent;
}

const doctor = async () => signedIn(await appOn(await tempDir()));

describe('Diseases', () => {
  it('start as an empty list', async () => {
    const response = await (await doctor()).get(URL);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ diseases: [] });
  });

  it('are added as Active, and listed', async () => {
    const agent = await doctor();

    const added = await agent.post(URL).send(ASTHMA);

    const disease = { id: expect.any(String), ...ASTHMA, status: 'active', deleted: false };
    expect(added.status).toBe(201);
    expect(added.body).toEqual(disease);
    expect((await agent.get(URL)).body).toEqual({ diseases: [disease] });
  });

  it('are stored trimmed, with runs of spaces made one', async () => {
    const added = await (await doctor())
      .post(URL)
      .send({ name: '  Bronchial \t  asthma ', category: ' Chest   and lungs ' });

    expect(added.body).toMatchObject({ name: 'Bronchial asthma', category: 'Chest and lungs' });
  });

  it.each([
    ['name', 'a missing', undefined, 'Enter a name.'],
    ['name', 'a blank', '   ', 'Enter a name.'],
    ['name', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['category', 'a missing', undefined, 'Enter a category.'],
    ['category', 'a blank', '   ', 'Enter a category.'],
    ['category', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
  ])('are refused for %s: %s one', async (field, _kind, value, message) => {
    const agent = await doctor();

    const response = await agent.post(URL).send({ ...ASTHMA, [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ field: `body.${field}`, message }]);
    expect((await agent.get(URL)).body.diseases).toEqual([]);
  });

  it('take 100 characters, counted after tidying', async () => {
    const name = 'a'.repeat(100);

    const added = await (await doctor()).post(URL).send({ ...ASTHMA, name: `  ${name}  ` });

    expect(added.body.name).toBe(name);
  });

  it('can be added as Inactive', async () => {
    const added = await (await doctor()).post(URL).send({ ...ASTHMA, status: 'inactive' });

    expect(added.body.status).toBe('inactive');
  });

  const EXISTS = { error: { code: 'disease_exists', message: 'Disease already exists.' } };

  it.each(['Asthma', 'ASTHMA', '  asthma  '])('cannot share a name: %j', async (name) => {
    const agent = await doctor();
    await agent.post(URL).send({ ...ASTHMA, status: 'inactive' });

    const response = await agent.post(URL).send({ name, category: 'Allergy' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual(EXISTS);
    expect((await agent.get(URL)).body.diseases).toHaveLength(1);
  });

  it('cannot both be added by two quick requests', async () => {
    const agent = await doctor();

    const responses = await Promise.all([
      agent.post(URL).send(ASTHMA),
      agent.post(URL).send({ ...ASTHMA, name: 'asthma' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await agent.get(URL)).body.diseases).toHaveLength(1);
  });

  it('take the stored spelling of a category that differs only in capitals', async () => {
    const agent = await doctor();
    await agent.post(URL).send(ASTHMA);

    const added = await agent.post(URL).send({ name: 'COPD', category: 'RESPIRATORY' });

    expect(added.body.category).toBe('Respiratory');
  });

  it('record who added them, and survive a restart', async () => {
    const dir = await tempDir();
    const agent = await signedIn(await appOn(dir));
    const { id } = (await agent.get('/api/session')).body;
    const { body } = await agent.post(URL).send(ASTHMA);

    const stored = JSON.parse(await readFile(join(dir, 'diseases.json'), 'utf8'));
    const restarted = await signedIn(await appOn(dir));

    expect(stored).toEqual([expect.objectContaining({ addedById: id })]);
    expect((await restarted.get(URL)).body).toEqual({ diseases: [body] });
  });

  it.each(['get', 'post'] as const)('need a session to %s', async (method) => {
    const response = await request(await appOn(await tempDir()))[method](URL).send(ASTHMA);

    expect(response.status).toBe(401);
  });

  it.each(['get', 'post'] as const)('need the right to %s', async (method) => {
    const manager = await signedIn(await appOn(await tempDir()), 'manager');

    const response = await manager[method](URL).send(ASTHMA);

    expect(response.status).toBe(403);
  });

  it('can be listed but not added with View alone', async () => {
    const app = await appOn(await tempDir());
    const admin = await signedIn(app, 'admin');
    const { roles } = (await admin.get('/api/roles')).body as {
      roles: { id: string; builtIn: string }[];
    };
    const { id } = roles.find((role) => role.builtIn === 'manager')!;
    await admin.put(`/api/roles/${id}/rights/disease-master`).send({ actions: ['view'] });
    const manager = await signedIn(app, 'manager');

    expect((await manager.get(URL)).status).toBe(200);
    expect((await manager.post(URL).send(ASTHMA)).status).toBe(403);
  });
});
