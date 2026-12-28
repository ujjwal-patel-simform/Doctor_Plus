import type { Store } from './json-store.js';

export const healthRepository = (store: Pick<Store<string>, 'check'>) => ({
  storageReadable: () => store.check(),
});

export type HealthRepository = ReturnType<typeof healthRepository>;
