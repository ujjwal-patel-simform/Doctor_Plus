import { createApp, type AppOptions } from '../src/app.js';
import { openStore } from '../src/repositories/json-store.js';
import { seed } from '../src/repositories/seed.js';

export const PASSWORD = 'Correct-Horse-9';

export async function appOn(dir: string, options: Partial<AppOptions> = {}) {
  const store = await openStore({ dir, seed });
  return createApp(store, {
    startingPassword: PASSWORD,
    production: false,
    now: () => new Date(),
    ...options,
  });
}
