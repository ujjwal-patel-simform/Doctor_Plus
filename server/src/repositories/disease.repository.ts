import {
  addUnlessRefused,
  changeUnlessRefused,
  type Entity,
  type Refusing,
} from './repository.js';
import type { Store } from './json-store.js';

export interface Disease {
  name: string;
  category: string;
  status: 'active' | 'inactive';
  /** A deleted Disease is kept, so that past records can still show it. */
  deleted: boolean;
  /** The id of the User who added it. */
  addedById: string;
  /** When and by whom (an id) it was last changed. One never changed has neither. */
  lastUpdatedAt?: string;
  lastUpdatedById?: string;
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
  add: <Refusal extends Refusing>(create: (all: Entity<Disease>[]) => Disease | Refusal) =>
    store.transaction((tx) =>
      addUnlessRefused<Disease, Refusal>(tx.repository<Disease>('diseases'), create),
    ),
  /**
   * Reads and changes a Disease, deleted or not, in one step with reading the
   * others. `change` returns the fields to save, or a refusal, which is passed
   * back and saves nothing. Undefined when there is no such Disease.
   */
  change: <Refusal extends Refusing>(
    id: string,
    change: (disease: Entity<Disease>, all: Entity<Disease>[]) => Partial<Disease> | Refusal,
  ) =>
    store.transaction((tx) =>
      changeUnlessRefused<Disease, Refusal>(tx.repository<Disease>('diseases'), id, change),
    ),
});

export type DiseaseRepository = ReturnType<typeof diseaseRepository>;
