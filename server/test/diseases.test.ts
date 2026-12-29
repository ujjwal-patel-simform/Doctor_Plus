import { readFile, writeFile } from 'node:fs/promises';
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

describe('Editing a Disease', () => {
  const EDITED = { name: 'Bronchial asthma', category: 'Chest', status: 'inactive' };

  /** A Doctor with one Disease, Asthma. */
  async function withAsthma(dir?: string) {
    const app = await appOn(dir ?? (await tempDir()));
    const agent = await signedIn(app);
    const { body } = await agent.post(URL).send(ASTHMA);
    return { app, agent, id: body.id as string, url: `${URL}/${body.id}` };
  }

  it('changes the name, category and status, both ways', async () => {
    const { agent, id, url } = await withAsthma();

    const edited = await agent.put(url).send(EDITED);

    expect(edited.status).toBe(200);
    expect(edited.body).toEqual({ id, ...EDITED, deleted: false });
    expect((await agent.get(URL)).body).toEqual({ diseases: [edited.body] });
    const back = await agent.put(url).send({ ...EDITED, status: 'active' });
    expect(back.body.status).toBe('active');
  });

  it('stores what was sent trimmed, with runs of spaces made one', async () => {
    const { agent, url } = await withAsthma();

    const edited = await agent
      .put(url)
      .send({ ...EDITED, name: '  Bronchial \t asthma ', category: ' Chest   and lungs ' });

    expect(edited.body).toMatchObject({ name: 'Bronchial asthma', category: 'Chest and lungs' });
  });

  it.each([
    ['name', 'a blank', '   ', 'Enter a name.'],
    ['name', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['category', 'a blank', '   ', 'Enter a category.'],
    ['category', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['status', 'a missing', undefined, 'Choose active or inactive.'],
  ])('is refused for %s: %s one', async (field, _kind, value, message) => {
    const { agent, url } = await withAsthma();

    const response = await agent.put(url).send({ ...EDITED, [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ field: `body.${field}`, message }]);
    expect((await agent.get(URL)).body.diseases[0]).toMatchObject(ASTHMA);
  });

  it.each(['COPD', '  copd '])('cannot take the name of another: %j', async (name) => {
    const { agent, url } = await withAsthma();
    await agent.post(URL).send({ name: 'COPD', category: 'Chest', status: 'inactive' });

    const response = await agent.put(url).send({ ...EDITED, name });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'disease_exists', message: 'Disease already exists.' },
    });
    expect((await agent.get(URL)).body.diseases[0]).toMatchObject(ASTHMA);
  });

  it('can change the capitals of its own name', async () => {
    const { agent, url } = await withAsthma();

    const edited = await agent.put(url).send({ ...EDITED, name: 'ASTHMA' });

    expect(edited.body.name).toBe('ASTHMA');
  });

  it('takes the spelling another Disease has for the category', async () => {
    const { agent, url } = await withAsthma();
    await agent.post(URL).send({ name: 'COPD', category: 'Chest' });

    const edited = await agent.put(url).send({ ...EDITED, category: 'CHEST' });

    expect(edited.body.category).toBe('Chest');
  });

  it('can change the capitals of a category no other Disease has', async () => {
    const { agent, url } = await withAsthma();

    const edited = await agent.put(url).send({ ...EDITED, category: 'RESPIRATORY' });

    expect(edited.body.category).toBe('RESPIRATORY');
  });

  it('is not done to a Disease that is not there', async () => {
    const { agent } = await withAsthma();

    const response = await agent.put(`${URL}/nothing`).send(EDITED);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'not_found', message: 'That Disease was not found.' },
    });
  });

  it('is not done to a deleted Disease', async () => {
    const dir = await tempDir();
    const now = new Date().toISOString();
    const gone = { ...ASTHMA, id: 'gone', status: 'active', deleted: true, addedById: 'x' };
    await writeFile(
      join(dir, 'diseases.json'),
      JSON.stringify([{ ...gone, createdAt: now, updatedAt: now }]),
    );
    const agent = await signedIn(await appOn(dir));

    const response = await agent.put(`${URL}/gone`).send(EDITED);

    expect(response.status).toBe(404);
    expect((await agent.get(URL)).body.diseases[0]).toMatchObject(ASTHMA);
  });

  it('records who changed it, and when', async () => {
    const dir = await tempDir();
    const { agent, url } = await withAsthma(dir);
    const { id } = (await agent.get('/api/session')).body;
    const before = new Date().toISOString();

    await agent.put(url).send(EDITED);

    const [stored] = JSON.parse(await readFile(join(dir, 'diseases.json'), 'utf8'));
    expect(stored).toMatchObject({ addedById: id, lastUpdatedById: id });
    expect(stored.lastUpdatedAt >= before).toBe(true);
  });

  it('needs a session', async () => {
    const { app, url } = await withAsthma();

    expect((await request(app).put(url).send(EDITED)).status).toBe(401);
  });

  it('needs the Edit right', async () => {
    const { app, url } = await withAsthma();
    const admin = await signedIn(app, 'admin');
    const { roles } = (await admin.get('/api/roles')).body as {
      roles: { id: string; builtIn: string }[];
    };
    const { id } = roles.find((role) => role.builtIn === 'manager')!;
    await admin.put(`/api/roles/${id}/rights/disease-master`).send({ actions: ['view', 'add'] });
    const manager = await signedIn(app, 'manager');

    expect((await manager.put(url).send(EDITED)).status).toBe(403);
  });
});

describe('Deleting and restoring a Disease', () => {
  const COPD = { name: 'COPD', category: 'Chest', status: 'inactive' };
  const NOT_FOUND = { error: { code: 'not_found', message: 'That Disease was not found.' } };

  /** A Doctor with one Disease, COPD, which is Inactive. */
  async function withCopd(dir?: string) {
    const folder = dir ?? (await tempDir());
    const app = await appOn(folder);
    const agent = await signedIn(app);
    const { body } = await agent.post(URL).send(COPD);
    return { dir: folder, app, agent, id: body.id as string, url: `${URL}/${body.id}` };
  }

  const stored = async (dir: string) =>
    JSON.parse(await readFile(join(dir, 'diseases.json'), 'utf8'))[0];

  it('keeps the record, marked deleted', async () => {
    const { dir, agent, id, url } = await withCopd();

    const response = await agent.delete(url);

    const gone = { id, ...COPD, deleted: true };
    expect(response.status).toBe(200);
    expect(response.body).toEqual(gone);
    expect((await agent.get(URL)).body).toEqual({ diseases: [gone] });
    expect(await stored(dir)).toMatchObject(gone);
  });

  it('is undone by restoring, with the category and status it had', async () => {
    const { agent, id, url } = await withCopd();
    await agent.delete(url);

    const response = await agent.post(`${url}/restore`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id, ...COPD, deleted: false });
    expect((await agent.get(URL)).body).toEqual({ diseases: [response.body] });
  });

  it.each([
    ['delete', (url: string) => ['delete', url] as const],
    ['restore', (url: string) => ['post', `${url}/restore`] as const],
  ])('records who did the %s, and when', async (action, call) => {
    const { dir, agent, url } = await withCopd();
    const { id } = (await agent.get('/api/session')).body;
    if (action === 'restore') await agent.delete(url);
    const before = new Date().toISOString();
    const [method, path] = call(url);

    await agent[method](path);

    const disease = await stored(dir);
    expect(disease.lastUpdatedById).toBe(id);
    expect(disease.lastUpdatedAt >= before).toBe(true);
  });

  it('cannot be done to a Disease already deleted', async () => {
    const { agent, url } = await withCopd();
    await agent.delete(url);

    const response = await agent.delete(url);

    expect(response.status).toBe(404);
    expect(response.body).toEqual(NOT_FOUND);
  });

  it('cannot restore a Disease that is not deleted', async () => {
    const { dir, agent, url } = await withCopd();

    const response = await agent.post(`${url}/restore`);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'not_deleted', message: 'That Disease has already been restored.' },
    });
    expect(await stored(dir)).not.toHaveProperty('lastUpdatedAt');
  });

  it('cannot be done to a Disease that is not there', async () => {
    const { agent } = await withCopd();

    for (const response of [
      await agent.delete(`${URL}/nothing`),
      await agent.post(`${URL}/nothing/restore`),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual(NOT_FOUND);
    }
  });

  it('needs a session', async () => {
    const { app, url } = await withCopd();

    expect((await request(app).delete(url)).status).toBe(401);
    expect((await request(app).post(`${url}/restore`)).status).toBe(401);
  });

  it('needs the Delete right, which is enough for both', async () => {
    const { app, url } = await withCopd();
    const admin = await signedIn(app, 'admin');
    const { roles } = (await admin.get('/api/roles')).body as {
      roles: { id: string; builtIn: string }[];
    };
    const { id } = roles.find((role) => role.builtIn === 'manager')!;
    const tick = (actions: string[]) =>
      admin.put(`/api/roles/${id}/rights/disease-master`).send({ actions });
    await tick(['view', 'add', 'edit']);
    const manager = await signedIn(app, 'manager');

    expect((await manager.delete(url)).status).toBe(403);
    expect((await manager.post(`${url}/restore`)).status).toBe(403);
    await tick(['view', 'delete']);
    expect((await manager.delete(url)).status).toBe(200);
    expect((await manager.post(`${url}/restore`)).status).toBe(200);
  });
});

describe('The name of a Deleted Disease', () => {
  const LUNG = { name: 'Lung disease', category: 'Chest', status: 'inactive' };
  const SPELLINGS = ['Lung disease', 'LUNG DISEASE', '  lung \t  Disease '];
  const ASK = {
    error: {
      code: 'disease_deleted_ask',
      message: 'This disease was deleted. Ask someone who can restore it.',
    },
  };

  /**
   * A deleted Disease and Asthma, with the Manager's Role ticked for these
   * actions.
   */
  async function withDeleted(actions: string[] = []) {
    const app = await appOn(await tempDir());
    const agent = await signedIn(app);
    const { body } = await agent.post(URL).send(LUNG);
    await agent.delete(`${URL}/${body.id}`);
    const asthma = await agent.post(URL).send(ASTHMA);
    const admin = await signedIn(app, 'admin');
    const { roles } = (await admin.get('/api/roles')).body as {
      roles: { id: string; builtIn: string }[];
    };
    const { id } = roles.find((role) => role.builtIn === 'manager')!;
    await admin.put(`/api/roles/${id}/rights/disease-master`).send({ actions });
    return {
      agent,
      manager: await signedIn(app, 'manager'),
      deleted: { id: body.id as string, ...LUNG, deleted: true },
      asthmaUrl: `${URL}/${asthma.body.id}`,
    };
  }

  it.each(SPELLINGS)('offers Restore when added: %j', async (name) => {
    const { agent, deleted } = await withDeleted();

    const response = await agent.post(URL).send({ name, category: 'Allergy' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'disease_deleted',
        message: 'This disease was deleted. Restore it instead.',
        disease: deleted,
      },
    });
    expect((await agent.get(URL)).body.diseases).toHaveLength(2);
  });

  it.each(SPELLINGS)('cannot be taken by renaming another: %j', async (name) => {
    const { agent, asthmaUrl } = await withDeleted();

    const response = await agent.put(asthmaUrl).send({ ...ASTHMA, name, status: 'active' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'deleted_disease_name',
        message: 'A deleted disease has this name. Restore it or choose another.',
      },
    });
    expect((await agent.get(URL)).body.diseases[1]).toMatchObject(ASTHMA);
  });

  it('says to ask someone, when adding without the Delete right', async () => {
    const { manager } = await withDeleted(['view', 'add']);

    const response = await manager.post(URL).send({ name: ' LUNG  disease', category: 'Chest' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual(ASK);
  });

  it('says to ask someone, when renaming without the Delete right', async () => {
    const { manager, asthmaUrl } = await withDeleted(['view', 'edit']);

    const response = await manager
      .put(asthmaUrl)
      .send({ ...ASTHMA, name: ' LUNG  disease', status: 'active' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual(ASK);
  });
});
