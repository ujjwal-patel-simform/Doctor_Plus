import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { validate } from '../src/middleware/validate.js';
import { openStore } from '../src/repositories/json-store.js';
import { seed } from '../src/repositories/seed.js';
import { tempDir } from './temp-dir.js';

async function appOn(dir: string) {
  return createApp(await openStore({ dir, seed }));
}

describe('GET /api/health', () => {
  it('reports that the API and storage work', async () => {
    const response = await request(await appOn(await tempDir())).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', storage: 'ok' });
  });

  it('answers 503 when a data file cannot be read', async () => {
    const dir = await tempDir();
    const app = await appOn(dir);
    await writeFile(join(dir, 'patients.json'), '{');

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ status: 'degraded', storage: 'error' });
  });
});

describe('API errors', () => {
  it('answers an unknown route with a JSON 404', async () => {
    const response = await request(await appOn(await tempDir())).get('/api/nothing');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it('answers a malformed JSON body with a 400', async () => {
    const response = await request(await appOn(await tempDir()))
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('bad_request');
  });
});

describe('request validation', () => {
  // No feature saves anything yet, so a throwaway route stands in.
  const app = express();
  app.use(express.json());
  app.post(
    '/things',
    validate({ body: z.strictObject({ name: z.string().min(1) }) }),
    (_req, res) => {
      res.status(201).json(res.locals['input']);
    },
  );
  app.use(errorHandler);

  it('passes on a valid request', async () => {
    const response = await request(app).post('/things').send({ name: 'x' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ body: { name: 'x' } });
  });

  it.each([{}, { name: '' }, { name: 'x', id: 'chosen-by-caller' }])('refuses %j', async (body) => {
    const response = await request(app).post('/things').send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_request');
  });
});
