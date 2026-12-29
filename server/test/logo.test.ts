import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

type Row = Record<string, unknown>;

/** Enough of each kind of file to be recognised by its content. */
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);
const LIMIT = 2 * 1024 * 1024;

async function signedIn(app: Express, username: string) {
  const agent = request.agent(app);
  await agent.post('/api/session').send({ username, password: PASSWORD }).expect(200);
  return agent;
}

async function setUp(dir?: string) {
  const app = await appOn(dir ?? (await tempDir()));
  const admin = await signedIn(app, 'admin');
  const list = async () => (await admin.get('/api/users')).body.users as Row[];
  const idOf = async (username: string) =>
    (await list()).find((user) => user['username'] === username)!['id'] as string;
  const url = `/api/users/${await idOf('meera')}/logo`;
  const upload = (bytes: Buffer, to = url) =>
    admin.put(to).set('Content-Type', 'application/octet-stream').send(bytes);
  const read = () => admin.get(url).buffer(true);
  return { app, admin, list, idOf, url, upload, read };
}

describe('a Doctor’s logo', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', JPEG],
  ])('is saved and read back as %s', async (type, bytes) => {
    const { upload, read } = await setUp();

    await upload(bytes).expect(200);
    const response = await read();

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe(type);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.body).toEqual(bytes);
  });

  it('is judged by its content, whatever it is said to be', async () => {
    const { admin, url, upload, read } = await setUp();
    await upload(PNG).expect(200);

    for (const [type, bytes] of [
      ['image/png', Buffer.from('GIF89a not a PNG')],
      ['image/jpeg', Buffer.from('<svg onload="x"/>')],
      ['application/json', Buffer.from('{}')],
      ['image/png', Buffer.alloc(0)],
    ] as const) {
      const response = await admin.put(url).set('Content-Type', type).send(bytes.toString());

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual({
        code: 'logo_type',
        message: 'Choose a JPG or PNG image.',
      });
    }
    expect((await read()).body).toEqual(PNG);
  });

  it('may be up to 2 MB', async () => {
    const { upload, read } = await setUp();
    const largest = Buffer.concat([PNG, Buffer.alloc(LIMIT - PNG.length)]);
    await upload(largest).expect(200);

    const response = await upload(Buffer.concat([largest, Buffer.alloc(1)]));

    expect(response.status).toBe(413);
    expect(response.body.error).toEqual({
      code: 'logo_too_large',
      message: 'Choose a logo of 2 MB or less.',
    });
    expect((await read()).body.equals(largest)).toBe(true);
  });

  it('changes its version when replaced, and is gone when removed', async () => {
    const { admin, url, upload, read, list } = await setUp();
    const meera = async () => (await list()).find((user) => user['username'] === 'meera')!;
    expect((await meera())['logoVersion']).toBe('');
    await read().expect(404);

    const first = (await upload(PNG)).body as Row;
    const second = (await upload(JPEG)).body as Row;

    expect(first['logoVersion']).not.toBe('');
    expect(second['logoVersion']).not.toBe(first['logoVersion']);
    expect((await meera())['logoVersion']).toBe(second['logoVersion']);
    expect((await read()).body).toEqual(JPEG);

    const removed = await admin.delete(url);

    expect(removed.status).toBe(200);
    expect(removed.body['logoVersion']).toBe('');
    await read().expect(404);
  });

  it('is stored outside the users table and survives a restart', async () => {
    const dir = await tempDir();
    await (await setUp(dir)).upload(PNG).expect(200);

    const { read } = await setUp(dir);

    expect((await read()).body).toEqual(PNG);
    const table = await readFile(join(dir, 'users.json'), 'utf8');
    expect(table).not.toContain(PNG.toString('base64'));
  });

  it('is only taken for a Doctor, and is kept if the Role changes', async () => {
    const { admin, idOf, url, upload, read, list } = await setUp();
    const manager = await idOf('manager');

    const refused = await upload(PNG, `/api/users/${manager}/logo`);

    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('not_doctor');

    await upload(PNG).expect(200);
    const meera = (await list()).find((user) => user['username'] === 'meera')!;
    const { id, logoVersion } = meera;
    // None of these is edited, and undefined is not sent.
    const unsent = { id: undefined, status: undefined, deleted: undefined, logoVersion: undefined };
    const history = { addedBy: undefined, lastUpdated: undefined };
    const details = { ...meera, ...unsent, ...history };
    const { roleId } = (await list()).find((user) => user['id'] === manager)!;
    const edited = await admin.put(`/api/users/${id}`).send({ ...details, roleId }).expect(200);

    expect(edited.body.logoVersion).toBe(logoVersion);
    const removal = await admin.delete(url).expect(409);
    expect(removal.body.error.code).toBe('not_doctor');
    expect((await read()).body).toEqual(PNG);
  });

  it('answers 404 for a User who does not exist', async () => {
    const { admin, upload } = await setUp();
    const url = '/api/users/..%2Fusers.json/logo';

    for (const response of [await admin.get(url), await upload(PNG, url), await admin.delete(url)]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('not_found');
    }
  });

  it.each([
    ['manager', [403, 403, 403]],
    // Meera is a Doctor, and so sees no Doctor, not even themselves.
    ['meera', [404, 404, 404]],
  ])('is refused to %s', async (username, statuses) => {
    const { app, url, upload, read } = await setUp();
    await upload(PNG).expect(200);
    const agent = await signedIn(app, username);

    const responses = [
      await agent.get(url),
      await agent.put(url).set('Content-Type', 'application/octet-stream').send(JPEG),
      await agent.delete(url),
    ];
    expect(responses.map((response) => response.status)).toEqual(statuses);
    expect((await read()).body).toEqual(PNG);
  });

  it('is refused without a session', async () => {
    const { app, url, upload } = await setUp();
    await upload(PNG).expect(200);

    await request(app).get(url).expect(401);
    await request(app).put(url).send('x').expect(401);
    await request(app).delete(url).expect(401);
  });
});
