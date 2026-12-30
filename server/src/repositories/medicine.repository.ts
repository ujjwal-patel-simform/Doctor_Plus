import {
  addUnlessRefused,
  changeUnlessRefused,
  isSaved,
  type Entity,
  type Refusing,
  type Repository,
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
  /** When and by whom (an id) it was last changed. One never changed has neither. */
  lastUpdatedAt?: string;
  lastUpdatedById?: string;
}

/** Every Medicine category and Medicine, deleted ones included. */
export interface MedicineList {
  categories: Entity<MedicineCategory>[];
  medicines: Entity<Medicine>[];
}

/** A Medicine category: one already stored, or one to create. */
type CategoryToUse = Entity<MedicineCategory> | MedicineCategory;

/** The changes to a Medicine, and the category it is to be under. */
export interface MedicineChange {
  category: CategoryToUse;
  /** Saved to that category too, if it is one already stored. */
  categoryChanges?: Partial<MedicineCategory>;
  medicine: Partial<Omit<Medicine, 'categoryId'>>;
}

/** A Medicine to add, and its category. */
export interface NewRecords {
  category: CategoryToUse;
  medicine: Omit<Medicine, 'categoryId'>;
}

type Tables = 'medicineCategories' | 'medicines';

/** The category as stored, adding it if it is new. Call it in a transaction. */
const findOrAddCategory = async (
  categories: Repository<MedicineCategory>,
  category: CategoryToUse,
): Promise<Entity<MedicineCategory>> =>
  'id' in category ? category : categories.add(category);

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
  add: <Refusal extends Refusing>(create: (list: MedicineList) => NewRecords | Refusal) =>
    store.transaction(async (tx) => {
      const categories = tx.repository<MedicineCategory>('medicineCategories');
      const medicines = tx.repository<Medicine>('medicines');
      const result = create({
        categories: await categories.list(),
        medicines: await medicines.list(),
      });
      if (!isSaved<NewRecords>(result)) return result as Refusal;
      const category = await findOrAddCategory(categories, result.category);
      const medicine = await medicines.add({ ...result.medicine, categoryId: category.id });
      return { category, medicine };
    }),
  /**
   * Changes a Medicine, deleted or not, adding its category if it is new, in one
   * save with reading what is there. `change` returns both, or a refusal, which
   * is passed back and saves nothing. Undefined when there is no such Medicine.
   */
  change: <Refusal extends Refusing>(
    id: string,
    change: (medicine: Entity<Medicine>, list: MedicineList) => MedicineChange | Refusal,
  ) =>
    store.transaction(async (tx) => {
      const categories = tx.repository<MedicineCategory>('medicineCategories');
      const medicines = tx.repository<Medicine>('medicines');
      const list = { categories: await categories.list(), medicines: await medicines.list() };
      const current = list.medicines.find((other) => other.id === id);
      if (!current) return undefined;
      const result = change(current, list);
      if (!isSaved<MedicineChange>(result)) return result as Refusal;
      let category = await findOrAddCategory(categories, result.category);
      if (result.categoryChanges) {
        category = (await categories.update(category.id, result.categoryChanges))!;
      }
      const changes = { ...result.medicine, categoryId: category.id };
      const medicine = (await medicines.update(id, changes))!;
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
   * Changes a category, deleted or not, in one save with reading the others and
   * the Medicines. Undefined when there is no such category.
   */
  changeCategory: <Refusal extends Refusing>(
    id: string,
    change: (
      category: Entity<MedicineCategory>,
      { categories, medicines }: MedicineList,
    ) => Partial<MedicineCategory> | Refusal,
  ) =>
    store.transaction(async (tx) => {
      const medicines = await tx.repository<Medicine>('medicines').list();
      return changeUnlessRefused<MedicineCategory, Refusal>(
        tx.repository<MedicineCategory>('medicineCategories'),
        id,
        (category, categories) => change(category, { categories, medicines }),
      );
    }),
});

export type MedicineRepository = ReturnType<typeof medicineRepository>;
