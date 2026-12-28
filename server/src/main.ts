import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openStore } from './repositories/json-store.js';
import { seed } from './repositories/seed.js';

// server/data, whether this runs from src/ or dist/.
const dir = process.env['DATA_DIR'] ?? fileURLToPath(new URL('../data', import.meta.url));
const port = Number(process.env['PORT'] ?? 3000);
const host = process.env['HOST'] ?? '127.0.0.1';

const store = await openStore({ dir, seed });

createApp(store).listen(port, host, (error) => {
  if (error) throw error;
  console.log(`API on http://${host}:${port}`);
});
