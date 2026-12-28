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

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

function clock() {
  let time = Date.parse('2026-03-01T08:00:00Z');
  return { now: () => new Date(time), pass: (ms: number) => (time += ms) };
}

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
    expect(response.body).toMatchObject({ username: 'meera' });
    const session = await readSession(app, cookieOf(response));
    expect(session.status).toBe(200);
    expect(session.body).toMatchObject({ username: 'meera' });
  });

  it('ignores capitals and surrounding spaces in the username', async () => {
    const response = await signIn(await appOn(await tempDir()), '  MeeRa ');

    expect(response.body).toMatchObject({ username: 'meera' });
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

    expect(session.body).toMatchObject({ username: 'meera' });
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

describe('signing out', () => {
  const signOut = (app: Express, cookie: string) =>
    request(app).delete('/api/session').set('Cookie', cookie.split(';')[0] ?? '');

  it('ends that session and clears the cookie', async () => {
    const app = await appOn(await tempDir());
    const cookie = cookieOf(await signIn(app, 'meera'));

    const response = await signOut(app, cookie);

    expect(response.status).toBe(204);
    expect(cookieOf(response)).toContain('session=;');
    expect(cookieOf(response)).toContain('Expires=Thu, 01 Jan 1970');
    expect((await readSession(app, cookie)).status).toBe(401);
  });

  it("leaves the User's other sessions alone", async () => {
    const app = await appOn(await tempDir());
    const here = cookieOf(await signIn(app, 'meera'));
    const elsewhere = cookieOf(await signIn(app, 'meera'));

    await signOut(app, here);

    expect((await readSession(app, elsewhere)).status).toBe(200);
  });

  it.each(['', 'session=made-up'])('succeeds without a session, for %j', async (cookie) => {
    const response = await signOut(await appOn(await tempDir()), cookie);

    expect(response.status).toBe(204);
  });
});

describe('a session', () => {
  it('is refused 12 hours after sign-in, however much it was used', async () => {
    const { now, pass } = clock();
    const app = await appOn(await tempDir(), { now });
    const cookie = cookieOf(await signIn(app, 'meera'));

    for (let hour = 1; hour < 12; hour++) {
      pass(HOUR);
      expect((await readSession(app, cookie)).status).toBe(200);
    }
    pass(HOUR - 1);
    expect((await readSession(app, cookie)).status).toBe(200);
    pass(1);
    const response = await readSession(app, cookie);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthenticated');
  });

  it('is removed once expired, at the next sign-in', async () => {
    const dir = await tempDir();
    const { now, pass } = clock();
    const app = await appOn(dir, { now });
    const stored = async () =>
      JSON.parse(await readFile(join(dir, 'sessions.json'), 'utf8')) as unknown[];
    await signIn(app, 'meera');
    pass(HOUR);
    await signIn(app, 'admin');

    pass(11 * HOUR);
    await signIn(app, 'manager');

    expect(await stored()).toHaveLength(2);
  });
});

describe('repeated wrong passwords', () => {
  async function fail(app: Express, username: string, times: number) {
    for (let i = 0; i < times; i++) {
      expect((await signIn(app, username, 'wrong')).status).toBe(401);
    }
  }

  it.each(['meera', 'nobody'])('blocks %s after five failures in a row', async (username) => {
    const app = await appOn(await tempDir());
    await fail(app, username, 5);

    const response = await signIn(app, username);

    expect(response.status).toBe(429);
    expect(response.body).toEqual({
      error: {
        code: 'too_many_attempts',
        message: 'Too many attempts. Try again in 15 minutes.',
      },
    });
    expect(response.get('Set-Cookie')).toBeUndefined();
  });

  it('counts a username however it is typed, and leaves the others alone', async () => {
    const app = await appOn(await tempDir());
    await fail(app, ' MEERA ', 3);
    await fail(app, 'Meera', 2);

    expect((await signIn(app, 'meera')).status).toBe(429);
    expect((await signIn(app, 'admin')).status).toBe(200);
  });

  it('lasts 15 minutes, however often it is tried, then starts counting again', async () => {
    const { now, pass } = clock();
    const app = await appOn(await tempDir(), { now });
    await fail(app, 'meera', 5);

    pass(10 * MINUTE);
    expect((await signIn(app, 'meera', 'wrong')).status).toBe(429);
    pass(5 * MINUTE - 1);
    expect((await signIn(app, 'meera')).status).toBe(429);
    pass(1);

    await fail(app, 'meera', 4);
    expect((await signIn(app, 'meera')).status).toBe(200);
  });

  it('starts counting again after a successful sign-in', async () => {
    const app = await appOn(await tempDir());
    await fail(app, 'meera', 4);
    expect((await signIn(app, 'meera')).status).toBe(200);

    await fail(app, 'meera', 4);

    expect((await signIn(app, 'meera')).status).toBe(200);
  });

  it('checks no more than five passwords sent at the same time', async () => {
    const app = await appOn(await tempDir());

    const responses = await Promise.all(
      Array.from({ length: 12 }, () => signIn(app, 'meera', 'wrong')),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([
      ...Array<number>(5).fill(401),
      ...Array<number>(7).fill(429),
    ]);
  });
});
