import {
  addUnlessRefused,
  changeUnlessRefused,
  isSaved,
  type Entity,
  type Refusing,
} from './repository.js';
import type { Store } from './json-store.js';

export interface MedicineCategory {
  name: string;
  /** A deleted Medicine category is kept, and can be restored. */
  deleted: boolean;
  /** The id of the User who added it. */
  addedById: string;
  /** When and by whom (an id) it was last changed. One never changed has neither. */
  lastUpdatedAt?: string;
  lastUpdatedById?: string;
}

export interface Medicine {
  name: string;
  categoryId: string;
  /** This and the two below may be blank. */
  strength: string;
  form: string;
  drugClass: string;
  status: 'active' | 'inactive';
  /** A deleted Medicine is kept, so that past records can still show it. */
  deleted: boolean;
  /** The id of the User who added it. */
  addedById: string;
}

/** Every Medicine category and Medicine, deleted ones included. */
export interface MedicineList {
  categories: Entity<MedicineCategory>[];
  medicines: Entity<Medicine>[];
}

/** A Medicine to add, and its category: one already stored, or one to create. */
export interface NewRecords {
  category: Entity<MedicineCategory> | MedicineCategory;
  medicine: Omit<Medicine, 'categoryId'>;
}

type Tables = 'medicineCategories' | 'medicines';

export const medicineRepository = (store: Pick<Store<Tables>, 'transaction'>) => ({
  /** Both tables, read together. */
  list: (): Promise<MedicineList> =>
    store.transaction(async (tx) => ({
      categories: await tx.repository<MedicineCategory>('medicineCategories').list(),
      medicines: await tx.repository<Medicine>('medicines').list(),
    })),
  /**
   * Adds a Medicine, and its category if it is new, in one save with reading
   * what is there. `create` returns them, or a refusal, which is passed back and
   * saves nothing.
   */
  add: <Refusal extends string>(create: (list: MedicineList) => NewRecords | Refusal) =>
    store.transaction(async (tx) => {
      const categories = tx.repository<MedicineCategory>('medicineCategories');
      const medicines = tx.repository<Medicine>('medicines');
      const result = create({
        categories: await categories.list(),
        medicines: await medicines.list(),
      });
      if (!isSaved<NewRecords>(result)) return result;
      const category =
        'id' in result.category ? result.category : await categories.add(result.category);
      const medicine = await medicines.add({ ...result.medicine, categoryId: category.id });
      return { category, medicine };
    }),
  /**
   * Adds a category on its own, in one save with reading the others, deleted
   * ones included.
   */
  addCategory: <Refusal extends Refusing>(
    create: (all: Entity<MedicineCategory>[]) => MedicineCategory | Refusal,
  ) =>
    store.transaction((tx) =>
      addUnlessRefused<MedicineCategory, Refusal>(
        tx.repository<MedicineCategory>('medicineCategories'),
        create,
      ),
    ),
  /**
   * Changes a category, deleted or not, in one save with reading the others.
   * Undefined when there is no such category.
   */
  changeCategory: <Refusal extends Refusing>(
    id: string,
    change: (
      category: Entity<MedicineCategory>,
      all: Entity<MedicineCategory>[],
    ) => Partial<MedicineCategory> | Refusal,
  ) =>
    store.transaction((tx) =>
      changeUnlessRefused<MedicineCategory, Refusal>(
        tx.repository<MedicineCategory>('medicineCategories'),
        id,
        change,
      ),
    ),
});

export type MedicineRepository = ReturnType<typeof medicineRepository>;
