import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openStore } from './repositories/json-store.js';
import { seed } from './repositories/seed.js';

// server/.env is optional. Variables already set win over it.
try {
  loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

// server/data, whether this runs from src/ or dist/.
const dir = process.env['DATA_DIR'] ?? fileURLToPath(new URL('../data', import.meta.url));
const port = Number(process.env['PORT'] ?? 3000);
const host = process.env['HOST'] ?? '127.0.0.1';

const store = await openStore({ dir, seed });

const app = await createApp(store, {
  startingPassword: process.env['STARTING_PASSWORD'],
  production: process.env['NODE_ENV'] === 'production',
  now: () => new Date(),
});

app.listen(port, host, (error) => {
  if (error) throw error;
  console.log(`API on http://${host}:${port}`);
});
