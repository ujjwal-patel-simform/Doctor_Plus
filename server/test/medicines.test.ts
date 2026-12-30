import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

const URL = '/api/medicines';
const CROCIN = {
  name: 'Crocin',
  category: 'Pain Killer',
  strength: '500 mg',
  form: 'Tablet',
  drugClass: 'Analgesic',
};

async function signedIn(app: Express, username = 'meera') {
  const agent = request.agent(app);
  await agent.post('/api/session').send({ username, password: PASSWORD });
  return agent;
}

const doctor = async () => signedIn(await appOn(await tempDir()));

/** A Manager with only these actions on Medicine master. */
async function managerWith(app: Express, actions: string[]) {
  const admin = await signedIn(app, 'admin');
  const { roles } = (await admin.get('/api/roles')).body as {
    roles: { id: string; builtIn: string }[];
  };
  const { id } = roles.find((role) => role.builtIn === 'manager')!;
  await admin.put(`/api/roles/${id}/rights/medicine-master`).send({ actions });
  return signedIn(app, 'manager');
}

describe('Medicines', () => {
  it('start as an empty list', async () => {
    const response = await (await doctor()).get(URL);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ categories: [], medicines: [] });
  });

  it('are added as Active with their new category, and listed', async () => {
    const agent = await doctor();

    const added = await agent.post(URL).send(CROCIN);

    const { category: name, ...details } = CROCIN;
    const category = { id: expect.any(String), name, deleted: false };
    const medicine = {
      id: expect.any(String),
      ...details,
      categoryId: added.body.category.id,
      status: 'active',
      deleted: false,
    };
    expect(added.status).toBe(201);
    expect(added.body).toEqual({ medicine, category });
    expect((await agent.get(URL)).body).toEqual({
      categories: [added.body.category],
      medicines: [added.body.medicine],
    });
  });

  it.each([
    ['name', 'a missing', undefined, 'Enter a name.'],
    ['name', 'a blank', '   ', 'Enter a name.'],
    ['category', 'a missing', undefined, 'Enter a category.'],
    ['category', 'a blank', '   ', 'Enter a category.'],
    ['name', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['category', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['strength', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['form', 'an unlisted', 'Powder', 'Choose a Form from the list.'],
    ['drugClass', 'a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['status', 'an unknown', 'gone', 'Choose active or inactive.'],
  ])('are refused for %s: %s one', async (field, _kind, value, message) => {
    const agent = await doctor();

    const response = await agent.post(URL).send({ ...CROCIN, [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ field: `body.${field}`, message }]);
    expect((await agent.get(URL)).body).toEqual({ categories: [], medicines: [] });
  });

  it('need only a name and a category', async () => {
    const added = await (await doctor()).post(URL).send({ name: 'ORS', category: 'Fluids' });

    expect(added.body.medicine).toMatchObject({
      strength: '',
      form: '',
      drugClass: '',
      status: 'active',
    });
  });

  it('are stored trimmed, with runs of spaces made one', async () => {
    const added = await (await doctor()).post(URL).send({
      name: ' Crocin \t Advance ',
      category: '  Pain   Killer ',
      strength: ' 500   mg ',
      form: ' Tablet ',
      drugClass: '  Non   opioid ',
    });

    expect(added.body.category.name).toBe('Pain Killer');
    expect(added.body.medicine).toMatchObject({
      name: 'Crocin Advance',
      strength: '500 mg',
      form: 'Tablet',
      drugClass: 'Non opioid',
    });
  });

  it.each(['Tablet', 'Syrup', 'Capsule', 'Sachet', 'Inhaler', 'Injection', 'Drops', 'Cream'])(
    'can have the Form %s',
    async (form) => {
      const added = await (await doctor()).post(URL).send({ ...CROCIN, form });

      expect(added.status).toBe(201);
      expect(added.body.medicine.form).toBe(form);
    },
  );

  it('take the stored spelling of a category and Drug class, and the listed one of a Form', async () => {
    const agent = await doctor();
    const first = await agent.post(URL).send(CROCIN);

    const added = await agent.post(URL).send({
      name: 'Dolo',
      category: ' PAIN   killer',
      form: 'TABLET',
      drugClass: ' analgesic ',
    });

    expect(added.body.category).toEqual(first.body.category);
    expect(added.body.medicine).toMatchObject({ form: 'Tablet', drugClass: 'Analgesic' });
    expect((await agent.get(URL)).body.categories).toHaveLength(1);
  });

  it.each([
    ['the same details', {}],
    ['other capitals', { name: 'CROCIN', strength: '500 MG', form: 'tablet' }],
    ['more spaces', { name: ' Crocin ', strength: '500   mg' }],
    ['another category and Drug class', { category: 'Fever', drugClass: '' }],
  ])('cannot be added twice, with %s', async (_, changes) => {
    const agent = await doctor();
    await agent.post(URL).send({ ...CROCIN, status: 'inactive' });

    const response = await agent.post(URL).send({ ...CROCIN, ...changes });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'medicine_exists', message: 'Medicine already exists.' },
    });
    const list = (await agent.get(URL)).body;
    expect(list.medicines).toHaveLength(1);
    expect(list.categories).toHaveLength(1);
  });

  it.each([
    ['another Strength', { strength: '650 mg' }],
    ['no Strength', { strength: '' }],
    ['another Form', { form: 'Syrup' }],
    ['no Form', { form: '' }],
  ])('can share a name with %s', async (_, changes) => {
    const agent = await doctor();
    await agent.post(URL).send(CROCIN);

    const response = await agent.post(URL).send({ ...CROCIN, ...changes });

    expect(response.status).toBe(201);
  });

  it('cannot both be added by two quick requests', async () => {
    const agent = await doctor();

    const responses = await Promise.all([
      agent.post(URL).send(CROCIN),
      agent.post(URL).send({ ...CROCIN, category: 'Fever' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const list = (await agent.get(URL)).body;
    expect(list.medicines).toHaveLength(1);
    expect(list.categories).toHaveLength(1);
  });

  it('record who added them, and survive a restart', async () => {
    const dir = await tempDir();
    const agent = await signedIn(await appOn(dir));
    const { id } = (await agent.get('/api/session')).body;
    await agent.post(URL).send(CROCIN);
    const before = (await agent.get(URL)).body;

    const restarted = await signedIn(await appOn(dir));

    for (const table of ['medicineCategories', 'medicines']) {
      const stored = JSON.parse(await readFile(join(dir, `${table}.json`), 'utf8'));
      expect(stored).toEqual([expect.objectContaining({ addedById: id })]);
    }
    expect((await restarted.get(URL)).body).toEqual(before);
  });

  it.each(['get', 'post'] as const)('need a session to %s', async (method) => {
    const response = await request(await appOn(await tempDir()))[method](URL).send(CROCIN);

    expect(response.status).toBe(401);
  });

  it.each(['manager', 'admin'])('are closed to %s by default', async (username) => {
    const agent = await signedIn(await appOn(await tempDir()), username);

    expect((await agent.get(URL)).status).toBe(403);
    expect((await agent.post(URL).send(CROCIN)).status).toBe(403);
  });

  it('can be listed but not added with View alone', async () => {
    const app = await appOn(await tempDir());
    const manager = await managerWith(app, ['view']);

    expect((await manager.get(URL)).status).toBe(200);
    expect((await manager.post(URL).send(CROCIN)).status).toBe(403);
  });
});

const CATEGORIES = `${URL}/categories`;

describe('Medicine categories', () => {
  const addTo = async (agent: Awaited<ReturnType<typeof signedIn>>, name: string) =>
    (await agent.post(CATEGORIES).send({ name })).body as { id: string; name: string };

  it('are added on their own, with no Medicines, and listed', async () => {
    const agent = await doctor();

    const added = await agent.post(CATEGORIES).send({ name: '  Pain   Killer ' });

    expect(added.status).toBe(201);
    expect(added.body).toEqual({ id: expect.any(String), name: 'Pain Killer', deleted: false });
    expect((await agent.get(URL)).body).toEqual({ categories: [added.body], medicines: [] });
  });

  it('are renamed, keeping their Medicines', async () => {
    const agent = await doctor();
    const { category, medicine } = (await agent.post(URL).send(CROCIN)).body;

    const renamed = await agent.put(`${CATEGORIES}/${category.id}`).send({ name: ' Fever ' });

    expect(renamed.status).toBe(200);
    expect(renamed.body).toEqual({ ...category, name: 'Fever' });
    expect((await agent.get(URL)).body).toEqual({
      categories: [renamed.body],
      medicines: [medicine],
    });
  });

  it.each([
    ['a missing', undefined, 'Enter a name.'],
    ['a blank', '   ', 'Enter a name.'],
    ['a long', 'a'.repeat(101), 'Use 100 characters or fewer.'],
  ])('need a name, and refuse %s one', async (_, name, message) => {
    const agent = await doctor();
    const { id } = await addTo(agent, 'Fever');

    const responses = [
      await agent.post(CATEGORIES).send({ name }),
      await agent.put(`${CATEGORIES}/${id}`).send({ name }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body.error.details).toEqual([{ field: 'body.name', message }]);
    }
    expect((await agent.get(URL)).body.categories).toMatchObject([{ name: 'Fever' }]);
  });

  it.each(['Pain Killer', ' PAIN   killer '])(
    'cannot take the name of another, as "%s"',
    async (name) => {
      const agent = await doctor();
      await addTo(agent, 'Pain Killer');
      const { id } = await addTo(agent, 'Fever');

      const responses = [
        await agent.post(CATEGORIES).send({ name }),
        await agent.put(`${CATEGORIES}/${id}`).send({ name }),
      ];

      for (const response of responses) {
        expect(response.status).toBe(409);
        expect(response.body).toEqual({
          error: { code: 'category_exists', message: 'Category already exists.' },
        });
      }
      const { categories } = (await agent.get(URL)).body;
      expect(categories.map((c: { name: string }) => c.name)).toEqual(['Pain Killer', 'Fever']);
    },
  );

  it('can have only the capitals of their own name changed', async () => {
    const agent = await doctor();
    const { id } = await addTo(agent, 'pain killer');

    const renamed = await agent.put(`${CATEGORIES}/${id}`).send({ name: 'Pain Killer' });

    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe('Pain Killer');
  });

  it('cannot both be added by two quick requests', async () => {
    const agent = await doctor();

    const responses = await Promise.all([
      agent.post(CATEGORIES).send({ name: 'Fever' }),
      agent.post(CATEGORIES).send({ name: 'fever' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it('cannot be renamed when there is none', async () => {
    const response = await (await doctor()).put(`${CATEGORIES}/none`).send({ name: 'Fever' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'not_found', message: 'That category was not found.' },
    });
  });

  it('record who added and last renamed them', async () => {
    const dir = await tempDir();
    const agent = await signedIn(await appOn(dir));
    const userId = (await agent.get('/api/session')).body.id;
    const { id } = await addTo(agent, 'Fever');

    await agent.put(`${CATEGORIES}/${id}`).send({ name: 'Cold' });

    const stored = JSON.parse(await readFile(join(dir, 'medicineCategories.json'), 'utf8'));
    expect(stored).toEqual([
      expect.objectContaining({
        name: 'Cold',
        addedById: userId,
        lastUpdatedById: userId,
        lastUpdatedAt: expect.any(String),
      }),
    ]);
  });

  it('need a session to add or rename', async () => {
    const app = await appOn(await tempDir());

    const added = await request(app).post(CATEGORIES).send({ name: 'Fever' });
    const renamed = await request(app).put(`${CATEGORIES}/any`).send({ name: 'Fever' });

    expect([added.status, renamed.status]).toEqual([401, 401]);
  });

  it.each([
    ['add', 201, 403],
    ['edit', 403, 200],
  ])('follow the %s right on its own', async (action, adding, renaming) => {
    const app = await appOn(await tempDir());
    const { id } = await addTo(await signedIn(app), 'Fever');
    const manager = await managerWith(app, ['view', action]);

    const added = await manager.post(CATEGORIES).send({ name: 'Cold' });
    const renamed = await manager.put(`${CATEGORIES}/${id}`).send({ name: 'Flu' });

    expect([added.status, renamed.status]).toEqual([adding, renaming]);
  });
});

describe('Editing a Medicine', () => {
  /** A Doctor with Crocin added, and the address to edit it at. */
  async function withCrocin() {
    const agent = await doctor();
    const { category, medicine } = (await agent.post(URL).send(CROCIN)).body;
    return { agent, category, medicine, url: `${URL}/${medicine.id}` };
  }

  it('changes every detail, moving it to a new category', async () => {
    const { agent, category, medicine, url } = await withCrocin();

    const edited = await agent.put(url).send({
      name: ' Dolo ',
      category: ' Fever ',
      strength: '650 mg',
      form: 'Syrup',
      drugClass: 'Antipyretic',
      status: 'inactive',
    });

    const fever = { id: expect.any(String), name: 'Fever', deleted: false };
    expect(edited.status).toBe(200);
    expect(edited.body).toEqual({
      category: fever,
      medicine: {
        ...medicine,
        name: 'Dolo',
        categoryId: edited.body.category.id,
        strength: '650 mg',
        form: 'Syrup',
        drugClass: 'Antipyretic',
        status: 'inactive',
      },
    });
    expect((await agent.get(URL)).body).toEqual({
      categories: [category, edited.body.category],
      medicines: [edited.body.medicine],
    });
  });

  it('can move it to a category already there, and make it Active again', async () => {
    const { agent, url } = await withCrocin();
    const fever = (await agent.post(CATEGORIES).send({ name: 'Fever' })).body;
    await agent.put(url).send({ ...CROCIN, status: 'inactive' });

    const edited = await agent.put(url).send({ ...CROCIN, category: 'FEVER', status: 'active' });

    expect(edited.body.category).toEqual(fever);
    expect(edited.body.medicine).toMatchObject({ categoryId: fever.id, status: 'active' });
    expect((await agent.get(URL)).body.categories).toHaveLength(2);
  });

  it('does not change the status when none is sent', async () => {
    const { agent, url } = await withCrocin();
    await agent.put(url).send({ ...CROCIN, status: 'inactive' });

    const edited = await agent.put(url).send(CROCIN);

    expect(edited.status).toBe(200);
    expect(edited.body.medicine.status).toBe('inactive');
  });

  it('keeps its category, though renamed, when none is sent', async () => {
    const { agent, category, url } = await withCrocin();
    await agent.put(`${CATEGORIES}/${category.id}`).send({ name: 'Aches' });

    const edited = await agent.put(url).send({ ...CROCIN, category: undefined });

    expect(edited.body.category).toEqual({ ...category, name: 'Aches' });
    expect((await agent.get(URL)).body.categories).toHaveLength(1);
  });

  it('can change the capitals of its own name and Drug class', async () => {
    const { agent, url } = await withCrocin();
    const changes = { name: 'CROCIN', drugClass: 'analgesic' };

    const edited = await agent.put(url).send({ ...CROCIN, ...changes });

    expect(edited.body.medicine).toMatchObject(changes);
  });

  it('takes the listed spelling of a Form, and the stored one of a Drug class', async () => {
    const { agent, url } = await withCrocin();
    await agent.post(URL).send({ name: 'ORS', category: 'Fluids', drugClass: 'Salts' });

    const edited = await agent.put(url).send({ ...CROCIN, form: 'SACHET', drugClass: 'SALTS' });

    expect(edited.body.medicine).toMatchObject({ form: 'Sachet', drugClass: 'Salts' });
  });

  it.each([
    ['the same details', {}],
    ['other capitals and spaces', { name: ' CROCIN ', strength: '500   MG', form: 'tablet' }],
  ])('cannot take those of another Medicine, with %s', async (_, changes) => {
    const { agent } = await withCrocin();
    const other = await agent.post(URL).send({ ...CROCIN, name: 'Dolo' });
    const before = (await agent.get(URL)).body;

    const response = await agent
      .put(`${URL}/${other.body.medicine.id}`)
      .send({ ...CROCIN, category: 'Fever', ...changes });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'medicine_exists', message: 'Medicine already exists.' },
    });
    // Nothing is saved, and no category is made.
    expect((await agent.get(URL)).body).toEqual(before);
  });

  it.each([
    ['name', '  ', 'Enter a name.'],
    ['category', '  ', 'Enter a category.'],
    ['strength', 'a'.repeat(101), 'Use 100 characters or fewer.'],
    ['status', 'gone', 'Choose active or inactive.'],
  ])('is refused for an unusable %s', async (field, value, message) => {
    const { agent, url } = await withCrocin();

    const response = await agent.put(url).send({ ...CROCIN, [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ field: `body.${field}`, message }]);
  });

  it('is refused when there is no such Medicine', async () => {
    const agent = await doctor();

    const response = await agent.put(`${URL}/none`).send(CROCIN);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'not_found', message: 'That medicine was not found.' },
    });
    expect((await agent.get(URL)).body).toEqual({ categories: [], medicines: [] });
  });

  it('records who last changed it, and when', async () => {
    const dir = await tempDir();
    const agent = await signedIn(await appOn(dir));
    const userId = (await agent.get('/api/session')).body.id;
    const { medicine } = (await agent.post(URL).send(CROCIN)).body;

    await agent.put(`${URL}/${medicine.id}`).send(CROCIN);

    const stored = JSON.parse(await readFile(join(dir, 'medicines.json'), 'utf8'));
    expect(stored).toEqual([
      expect.objectContaining({
        addedById: userId,
        lastUpdatedById: userId,
        lastUpdatedAt: expect.any(String),
      }),
    ]);
  });

  it('needs a session', async () => {
    const response = await request(await appOn(await tempDir())).put(`${URL}/any`).send(CROCIN);

    expect(response.status).toBe(401);
  });

  it.each([
    [['view', 'add'], 403],
    [['view', 'edit'], 200],
  ])('follows the Edit right: %s answers %s, new category and all', async (actions, status) => {
    const app = await appOn(await tempDir());
    const { medicine } = (await (await signedIn(app)).post(URL).send(CROCIN)).body;
    const manager = await managerWith(app, actions);

    const response = await manager
      .put(`${URL}/${medicine.id}`)
      .send({ ...CROCIN, category: 'Fever' });

    expect(response.status).toBe(status);
  });
});

describe('Deleting and restoring a Medicine', () => {
  /** A Doctor with an Inactive Crocin, and the urls for it. */
  async function withCrocin(dir?: string) {
    const app = await appOn(dir ?? (await tempDir()));
    const agent = await signedIn(app);
    const added = await agent.post(URL).send({ ...CROCIN, status: 'inactive' });
    const { medicine, category } = added.body;
    const url = `${URL}/${medicine.id}`;
    return { app, agent, medicine, category, url, restore: `${url}/restore` };
  }

  it('keeps the record, and restores it as it was', async () => {
    const dir = await tempDir();
    const { agent, medicine, category, url, restore } = await withCrocin(dir);

    const deleted = await agent.delete(url);

    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ category, medicine: { ...medicine, deleted: true } });
    expect((await agent.get(URL)).body.medicines).toEqual([{ ...medicine, deleted: true }]);

    const restored = await agent.post(restore);

    expect(restored.status).toBe(200);
    expect(restored.body).toEqual({ category, medicine });
    expect((await agent.get(URL)).body.medicines).toEqual([medicine]);
  });

  it('records who did it, and when', async () => {
    const dir = await tempDir();
    const { agent, url } = await withCrocin(dir);
    const userId = (await agent.get('/api/session')).body.id;

    await agent.delete(url);

    const stored = JSON.parse(await readFile(join(dir, 'medicines.json'), 'utf8'));
    expect(stored).toEqual([
      expect.objectContaining({
        deleted: true,
        lastUpdatedById: userId,
        lastUpdatedAt: expect.any(String),
      }),
    ]);
  });

  it('leaves a Deleted Medicine uneditable, and its details taken', async () => {
    const { agent, url } = await withCrocin();
    await agent.delete(url);

    const edited = await agent.put(url).send(CROCIN);
    const added = await agent.post(URL).send(CROCIN);
    const other = await agent.post(URL).send({ ...CROCIN, name: 'Dolo' });
    const taken = await agent.put(`${URL}/${other.body.medicine.id}`).send(CROCIN);

    expect(taken.body.error.code).toBe('deleted_medicine_details');
    expect(edited.status).toBe(404);
    expect(added.status).toBe(409);
    expect(added.body.error.code).toBe('medicine_deleted');
  });

  it('cannot delete twice, or restore what is not deleted', async () => {
    const { agent, url, restore } = await withCrocin();

    const early = await agent.post(restore);
    await agent.delete(url);
    const again = await agent.delete(url);

    expect(early.status).toBe(409);
    expect(early.body).toEqual({
      error: { code: 'not_deleted', message: 'That medicine has already been restored.' },
    });
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('not_found');
  });

  it('cannot delete or restore what there is none of', async () => {
    const agent = await doctor();

    expect((await agent.delete(`${URL}/none`)).status).toBe(404);
    expect((await agent.post(`${URL}/none/restore`)).status).toBe(404);
  });

  it('needs a session', async () => {
    const app = await appOn(await tempDir());

    expect((await request(app).delete(`${URL}/any`)).status).toBe(401);
    expect((await request(app).post(`${URL}/any/restore`)).status).toBe(401);
  });

  it.each([
    [['view', 'add', 'edit'], 403],
    [['view', 'delete'], 200],
  ])('follows the Delete right: %s answers %s', async (actions, status) => {
    const { app, url, restore } = await withCrocin();
    const manager = await managerWith(app, actions);

    expect((await manager.delete(url)).status).toBe(status);
    expect((await manager.post(restore)).status).toBe(status);
  });
});

describe('Deleting and restoring a Medicine category', () => {
  const HAS_MEDICINES = {
    error: { code: 'category_has_medicines', message: 'Move or delete its medicines first.' },
  };

  /** A Doctor with Crocin under Pain Killer, and the urls for the category. */
  async function withCrocin(changes: object = {}, dir?: string) {
    const app = await appOn(dir ?? (await tempDir()));
    const agent = await signedIn(app);
    const { medicine, category } = (await agent.post(URL).send({ ...CROCIN, ...changes })).body;
    const url = `${CATEGORIES}/${category.id}`;
    const medicineUrl = `${URL}/${medicine.id}`;
    return { app, agent, medicine, category, url, restore: `${url}/restore`, medicineUrl };
  }

  /** As above, with Crocin and then its category deleted. */
  async function withBothDeleted() {
    const made = await withCrocin();
    await made.agent.delete(made.medicineUrl);
    await made.agent.delete(made.url);
    return made;
  }

  it('keeps the record, and restores it without its Deleted Medicines', async () => {
    const { agent, medicine, category, url, restore, medicineUrl } = await withCrocin();
    await agent.delete(medicineUrl);

    const deleted = await agent.delete(url);

    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ ...category, deleted: true });
    expect((await agent.get(URL)).body.categories).toEqual([{ ...category, deleted: true }]);

    const restored = await agent.post(restore);

    expect(restored.status).toBe(200);
    expect(restored.body).toEqual(category);
    expect((await agent.get(URL)).body).toEqual({
      categories: [category],
      medicines: [{ ...medicine, deleted: true }],
    });
  });

  it.each(['active', 'inactive'])('cannot delete one with an %s Medicine', async (status) => {
    const { agent, category, url } = await withCrocin({ status });

    const response = await agent.delete(url);

    expect(response.status).toBe(409);
    expect(response.body).toEqual(HAS_MEDICINES);
    expect((await agent.get(URL)).body.categories).toEqual([category]);
  });

  it('never leaves a Medicine under one, though both are asked at once', async () => {
    const agent = await doctor();
    const { id } = (await agent.post(CATEGORIES).send({ name: 'Pain Killer' })).body;

    await Promise.all([agent.delete(`${CATEGORIES}/${id}`), agent.post(URL).send(CROCIN)]);

    const { categories, medicines } = (await agent.get(URL)).body;
    expect(categories[0].deleted && medicines.length > 0).toBe(false);
  });

  it('restores it along with one of its Deleted Medicines', async () => {
    const { agent, medicine, category, medicineUrl } = await withBothDeleted();

    const restored = await agent.post(`${medicineUrl}/restore`);

    expect(restored.status).toBe(200);
    expect(restored.body).toEqual({ category, medicine });
    expect((await agent.get(URL)).body).toEqual({
      categories: [category],
      medicines: [medicine],
    });
  });

  it('cannot be renamed, or deleted again', async () => {
    const { agent, url, restore } = await withCrocin();
    const early = await agent.post(restore);
    await agent.delete(`${URL}/${(await agent.get(URL)).body.medicines[0].id}`);
    await agent.delete(url);

    const renamed = await agent.put(url).send({ name: 'Fever' });
    const again = await agent.delete(url);

    expect(early.status).toBe(409);
    expect(early.body).toEqual({
      error: { code: 'not_deleted', message: 'That category has already been restored.' },
    });
    expect([renamed.status, again.status]).toEqual([404, 404]);
  });

  it('cannot delete or restore what there is none of', async () => {
    const agent = await doctor();

    expect((await agent.delete(`${CATEGORIES}/none`)).status).toBe(404);
    expect((await agent.post(`${CATEGORIES}/none/restore`)).status).toBe(404);
  });

  it('records who did it, and when', async () => {
    const dir = await tempDir();
    const { agent, url, medicineUrl } = await withCrocin({}, dir);
    const userId = (await agent.get('/api/session')).body.id;
    await agent.delete(medicineUrl);

    await agent.delete(url);

    const stored = JSON.parse(await readFile(join(dir, 'medicineCategories.json'), 'utf8'));
    expect(stored).toEqual([
      expect.objectContaining({
        deleted: true,
        lastUpdatedById: userId,
        lastUpdatedAt: expect.any(String),
      }),
    ]);
  });

  it('needs a session', async () => {
    const app = await appOn(await tempDir());

    expect((await request(app).delete(`${CATEGORIES}/any`)).status).toBe(401);
    expect((await request(app).post(`${CATEGORIES}/any/restore`)).status).toBe(401);
  });

  it.each([
    [['view', 'add', 'edit'], 403],
    [['view', 'delete'], 200],
  ])('follows the Delete right: %s answers %s', async (actions, status) => {
    const { app, url, restore, medicineUrl, agent } = await withCrocin();
    await agent.delete(medicineUrl);
    const manager = await managerWith(app, actions);

    expect((await manager.delete(url)).status).toBe(status);
    expect((await manager.post(restore)).status).toBe(status);
  });
});

describe('Entering a deleted name', () => {
  const ASK = 'This was deleted. Ask someone who can restore it.';
  const DOLO = { ...CROCIN, name: 'Dolo', category: 'Fever' };

  /**
   * A Doctor with Crocin and its category Pain Killer deleted, and Dolo under
   * Fever kept. `keepCategory` leaves Pain Killer not deleted.
   */
  async function withDeleted({ keepCategory = false } = {}) {
    const app = await appOn(await tempDir());
    const agent = await signedIn(app);
    const crocin = (await agent.post(URL).send(CROCIN)).body;
    const dolo = (await agent.post(URL).send(DOLO)).body;
    await agent.delete(`${URL}/${crocin.medicine.id}`);
    if (!keepCategory) await agent.delete(`${CATEGORIES}/${crocin.category.id}`);
    const before = (await agent.get(URL)).body;
    return {
      ...{ app, agent, before },
      medicine: { ...crocin.medicine, deleted: true },
      category: { ...crocin.category, deleted: !keepCategory },
      doloUrl: `${URL}/${dolo.medicine.id}`,
      feverUrl: `${CATEGORIES}/${dolo.category.id}`,
    };
  }

  const SHOUTED = { ...CROCIN, name: ' CROCIN ', category: 'Fever', form: 'tablet' };

  it('when adding a Medicine, answers with it and its category, to restore', async () => {
    const { agent, before, medicine, category } = await withDeleted();

    const response = await agent.post(URL).send(SHOUTED);

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'medicine_deleted',
      message: 'This medicine was deleted. Restore it instead.',
      medicine,
      category,
    });
    expect((await agent.get(URL)).body).toEqual(before);
  });

  it('when adding a category, or a Medicine under it, answers with the category', async () => {
    const { agent, before, category } = await withDeleted();

    const responses = [
      await agent.post(CATEGORIES).send({ name: 'pain  killer' }),
      await agent.post(URL).send({ ...CROCIN, name: 'Brufen', category: 'PAIN KILLER' }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'category_deleted',
        message: 'This category was deleted. Restore it instead.',
        category,
      });
    }
    expect((await agent.get(URL)).body).toEqual(before);
  });

  it('gives the Medicine refusal when the category would be refused too', async () => {
    const { agent } = await withDeleted();
    await agent.post(URL).send({ ...DOLO, name: 'Ors' });

    const deleted = await agent.post(URL).send(CROCIN);
    const live = await agent.post(URL).send({ ...DOLO, category: 'Pain Killer' });

    expect(deleted.body.error.code).toBe('medicine_deleted');
    expect(live.body.error.code).toBe('medicine_exists');
  });

  it('when editing or renaming, says so without the record', async () => {
    const { agent, before, doloUrl, feverUrl } = await withDeleted();
    const details = {
      code: 'deleted_medicine_details',
      message: 'A deleted medicine has these details. Restore it or change them.',
    };
    const name = {
      code: 'deleted_category_name',
      message: 'A deleted category has this name. Restore it or choose another.',
    };

    const responses = [
      await agent.put(doloUrl).send({ ...CROCIN, category: 'Fever' }),
      await agent.put(doloUrl).send({ ...DOLO, category: 'Pain Killer' }),
      await agent.put(feverUrl).send({ name: 'Pain Killer' }),
    ];

    expect(responses.map((response) => response.status)).toEqual([409, 409, 409]);
    expect(responses.map((response) => response.body.error)).toEqual([details, name, name]);
    expect((await agent.get(URL)).body).toEqual(before);
  });

  it('tells whoever cannot restore it to ask someone who can', async () => {
    const { app, doloUrl, feverUrl } = await withDeleted();
    const manager = await managerWith(app, ['view', 'add', 'edit']);
    const medicine = { code: 'medicine_deleted_ask', message: ASK };
    const category = { code: 'category_deleted_ask', message: ASK };

    const responses = [
      await manager.post(URL).send(CROCIN),
      await manager.put(doloUrl).send({ ...CROCIN, category: 'Fever' }),
      await manager.post(CATEGORIES).send({ name: 'Pain Killer' }),
      await manager.post(URL).send({ ...DOLO, name: 'Ors', category: 'Pain Killer' }),
      await manager.put(feverUrl).send({ name: 'Pain Killer' }),
    ];

    expect(responses.map((response) => response.body.error)).toEqual([
      medicine,
      medicine,
      category,
      category,
      category,
    ]);
  });

  it('still refuses a Deleted Medicine whose category is kept', async () => {
    const { agent, medicine, category } = await withDeleted({ keepCategory: true });

    const response = await agent.post(URL).send(CROCIN);

    expect(response.body.error).toMatchObject({ medicine, category });
  });
});
