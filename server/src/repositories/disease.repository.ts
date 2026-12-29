import type { Entity } from './repository.js';
import type { Store } from './json-store.js';

export interface Disease {
  name: string;
  category: string;
  status: 'active' | 'inactive';
  /** A deleted Disease is kept, so that past records can still show it. */
  deleted: boolean;
  /** The id of the User who added it. */
  addedById: string;
}

export const diseaseRepository = (
  store: Pick<Store<'diseases'>, 'repository' | 'transaction'>,
) => ({
  list: () => store.repository<Disease>('diseases').list(),
  /**
   * Adds a Disease in one step with reading the others, deleted ones included.
   * `create` returns the Disease, or a refusal, which is passed back and saves
   * nothing.
   */
  add: <Refusal extends string>(create: (all: Entity<Disease>[]) => Disease | Refusal) =>
    store.transaction(async (tx) => {
      const repository = tx.repository<Disease>('diseases');
      const result = create(await repository.list());
      return typeof result === 'string' ? result : repository.add(result);
    }),
});

export type DiseaseRepository = ReturnType<typeof diseaseRepository>;
