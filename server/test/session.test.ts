import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { tempDir } from './temp-dir.js';
import { appOn, PASSWORD } from './test-app.js';

const users = async (dir: string) =>
  JSON.parse(await readFile(join(dir, 'users.json'), 'utf8')) as {
    username: string;
    passwordHash: string;
  }[];

describe('starting the app', () => {
  it.each([undefined, ''])('refuses to start when the Starting password is %j', async (value) => {
    await expect(appOn(await tempDir(), { startingPassword: value })).rejects.toThrow(
      'STARTING_PASSWORD',
    );
  });

  it('creates the first Users, each with their own hash of the Starting password', async () => {
    const dir = await tempDir();
    await appOn(dir);

    const created = await users(dir);
    expect(created.map((user) => user.username)).toEqual(['admin', 'manager', 'meera']);
    expect(new Set(created.map((user) => user.passwordHash)).size).toBe(3);
    expect(JSON.stringify(created)).not.toContain(PASSWORD);
  });

  it('adds no Users when some exist', async () => {
    const dir = await tempDir();
    await appOn(dir);
    const before = await users(dir);

    await appOn(dir, { startingPassword: 'Another-password-1' });

    expect(await users(dir)).toEqual(before);
  });

  it('adds no Users in production', async () => {
    const dir = await tempDir();
    await appOn(dir, { production: true });

    expect(await users(dir)).toEqual([]);
  });
});

async function signIn(app: Express, username: string, password = PASSWORD) {
  return request(app).post('/api/session').send({ username, password });
}

const cookieOf = (response: request.Response) => response.get('Set-Cookie')?.[0] ?? '';
const readSession = (app: Express, cookie: string) =>
  request(app).get('/api/session').set('Cookie', cookie.split(';')[0] ?? '');

describe('signing in', () => {
  it('signs the User in and remembers them', async () => {
    const app = await appOn(await tempDir());

    const response = await signIn(app, 'meera');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ username: 'meera' });
    const session = await readSession(app, cookieOf(response));
    expect(session.status).toBe(200);
    expect(session.body).toEqual({ username: 'meera' });
  });

  it('ignores capitals and surrounding spaces in the username', async () => {
    const response = await signIn(await appOn(await tempDir()), '  MeeRa ');

    expect(response.body).toEqual({ username: 'meera' });
  });

  it.each([PASSWORD.toLowerCase(), ` ${PASSWORD}`, `${PASSWORD} `, ''])(
    'matches the password exactly, refusing %j',
    async (password) => {
      const response = await signIn(await appOn(await tempDir()), 'meera', password);

      expect(response.status).toBe(401);
    },
  );

  it('answers an unknown username exactly as a wrong password', async () => {
    const app = await appOn(await tempDir());

    const unknown = await signIn(app, 'nobody');
    const wrong = await signIn(app, 'meera', 'wrong');

    for (const response of [unknown, wrong]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: { code: 'invalid_credentials', message: 'Wrong username or password.' },
      });
      expect(response.get('Set-Cookie')).toBeUndefined();
    }
  });

  it('refuses a request without a username and password', async () => {
    const response = await request(await appOn(await tempDir()))
      .post('/api/session')
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_request');
  });

  it('keeps the cookie from scripts and other sites', async () => {
    const cookie = cookieOf(await signIn(await appOn(await tempDir()), 'meera'));

    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).not.toContain('Secure');
  });

  it('marks the cookie secure in production', async () => {
    const dir = await tempDir();
    await appOn(dir);

    const cookie = cookieOf(await signIn(await appOn(dir, { production: true }), 'meera'));

    expect(cookie).toContain('Secure');
  });

  it('keeps the User signed in after a restart', async () => {
    const dir = await tempDir();
    const cookie = cookieOf(await signIn(await appOn(dir), 'meera'));

    const session = await readSession(await appOn(dir), cookie);

    expect(session.body).toEqual({ username: 'meera' });
  });

  it('stores no password or session token', async () => {
    const dir = await tempDir();
    const cookie = cookieOf(await signIn(await appOn(dir), 'meera'));
    const token = /^session=([^;]+)/.exec(cookie)?.[1] ?? '';

    const files = await Promise.all(
      (await readdir(dir)).map((name) => readFile(join(dir, name), 'utf8')),
    );

    expect(token.length).toBeGreaterThan(20);
    expect(files.join()).not.toContain(token);
    expect(files.join()).not.toContain(PASSWORD);
  });
});

describe('without a session', () => {
  it.each(['', 'session=made-up'])('says so for the cookie %j', async (cookie) => {
    const response = await readSession(await appOn(await tempDir()), cookie);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthenticated');
  });

  it('refuses every other API route', async () => {
    const response = await request(await appOn(await tempDir())).get('/api/nothing');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthenticated');
  });

  it('still answers the health check', async () => {
    const response = await request(await appOn(await tempDir())).get('/api/health');

    expect(response.status).toBe(200);
  });
});
