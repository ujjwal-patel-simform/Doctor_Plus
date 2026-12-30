import { isSaved, type Entity, type Refusing } from '../repositories/repository.js';
import type {
  Medicine,
  MedicineCategory,
  MedicineRepository,
} from '../repositories/medicine.repository.js';

/** A Medicine category as callers see it. Who added it is recorded, not shown. */
function describeCategory({ id, name, deleted }: Entity<MedicineCategory>) {
  return { id, name, deleted };
}

/** A Medicine as callers see it. */
function describeMedicine(medicine: Entity<Medicine>) {
  const { id, name, categoryId, strength, form, drugClass, status, deleted } = medicine;
  return { id, name, categoryId, strength, form, drugClass, status, deleted };
}

export type NewMedicine = Pick<
  Medicine,
  'name' | 'strength' | 'form' | 'drugClass' | 'status'
> & {
  /** The name of its Medicine category. */
  category: string;
};

/** As a new Medicine, but the category and status may be left out. */
export type MedicineEdit = Omit<NewMedicine, 'category' | 'status'> &
  Partial<Pick<NewMedicine, 'category' | 'status'>>;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The details are those of a Deleted Medicine, which restoring would bring back. */
export interface MedicineDeleted {
  refusal: 'medicine_deleted';
  medicine: ReturnType<typeof describeMedicine>;
  category: ReturnType<typeof describeCategory>;
}

/** The name is that of a Deleted Medicine category. */
export interface CategoryDeleted {
  refusal: 'category_deleted';
  category: ReturnType<typeof describeCategory>;
}

const categoryDeleted = (category: Entity<MedicineCategory>): CategoryDeleted => ({
  refusal: 'category_deleted',
  category: describeCategory(category),
});

type MedicineDetails = Pick<Medicine, 'name' | 'strength' | 'form'>;

/**
 * Why a Medicine cannot have these details, if another has them: no two share a
 * name, Strength and Form, ignoring capitals.
 */
function detailsRefusal(
  others: Entity<Medicine>[],
  categories: Entity<MedicineCategory>[],
  details: MedicineDetails,
): 'medicine_exists' | MedicineDeleted | undefined {
  const other = others.find(
    (medicine) =>
      same(medicine.name, details.name) &&
      same(medicine.strength, details.strength) &&
      same(medicine.form, details.form),
  );
  if (!other) return undefined;
  if (!other.deleted) return 'medicine_exists';
  return {
    refusal: 'medicine_deleted',
    medicine: describeMedicine(other),
    category: describeCategory(categoryOf(categories, other)),
  };
}

/**
 * The category of this name, or the fields of one to create. A deleted one
 * cannot have a Medicine put in it.
 */
const categoryNamed = (categories: Entity<MedicineCategory>[], name: string, addedById: string) => {
  const found = categories.find((other) => same(other.name, name));
  if (found?.deleted) return categoryDeleted(found);
  return found ?? { name, deleted: false, addedById };
};

/** The category a Medicine is under. */
const categoryOf = (categories: Entity<MedicineCategory>[], { categoryId }: Medicine) =>
  categories.find((category) => category.id === categoryId)!;

/**
 * The fields to save for a Medicine, with Form and Drug class spelled as these
 * others spell them.
 */
const spelledAsStored = <Fields extends Pick<Medicine, 'form' | 'drugClass'>>(
  others: Medicine[],
  fields: Fields,
) => ({
  ...fields,
  form: storedSpelling(others, 'form', fields.form),
  drugClass: storedSpelling(others, 'drugClass', fields.drugClass),
});

/** A saved Medicine and its category, as callers see them. */
const describeBoth = (saved: {
  medicine: Entity<Medicine>;
  category: Entity<MedicineCategory>;
}) => ({
  medicine: describeMedicine(saved.medicine),
  category: describeCategory(saved.category),
});

/**
 * Why a category cannot have this name, if another has it: names are unique
 * ignoring capitals, counting deleted ones.
 */
function nameRefusal(others: Entity<MedicineCategory>[], name: string) {
  const other = others.find((category) => same(category.name, name));
  if (!other) return undefined;
  return other.deleted ? categoryDeleted(other) : 'category_exists';
}

/** The stored spelling of a value that differs only in capitals, or the value. */
const storedSpelling = (medicines: Medicine[], field: 'form' | 'drugClass', value: string) =>
  medicines.find((medicine) => same(medicine[field], value))?.[field] ?? value;

/** What is saved to record who changed a record, and when. */
const updatedBy = (editorId: string) => ({
  lastUpdatedAt: new Date().toISOString(),
  lastUpdatedById: editorId,
});

/** The change that marks a record deleted or not. */
const markedDeleted = (deleted: boolean, editorId: string) => ({
  deleted,
  ...updatedBy(editorId),
});

/** What a change to one category came to: it, or why there is none. */
function categoryOutcome<Refusal extends Refusing>(
  result: Entity<MedicineCategory> | Refusal | undefined,
) {
  if (result === undefined) return 'category_not_found';
  return isSaved<Entity<MedicineCategory>>(result) ? describeCategory(result) : result;
}

/** What a change to one Medicine came to: it and its category, or why there is none. */
function outcome<Refusal extends Refusing>(
  result: Parameters<typeof describeBoth>[0] | Refusal | undefined,
) {
  if (result === undefined) return 'medicine_not_found';
  return isSaved<Parameters<typeof describeBoth>[0]>(result) ? describeBoth(result) : result;
}

export const medicineService = (repository: MedicineRepository) => ({
  /** Every Medicine category and Medicine, deleted ones included. */
  async list() {
    const { categories, medicines } = await repository.list();
    return {
      categories: categories.map(describeCategory),
      medicines: medicines.map(describeMedicine),
    };
  },

  /**
   * Adds a Medicine, creating its category if none has that name. The text must
   * already be tidied. No two Medicines share a name, Strength and Form,
   * counting Inactive and Deleted ones, across all categories.
   */
  async add({ category, ...fields }: NewMedicine, addedById: string) {
    type Refusal = 'medicine_exists' | MedicineDeleted | CategoryDeleted;
    const result = await repository.add<Refusal>(({ categories, medicines }) => {
      const taken = detailsRefusal(medicines, categories, fields);
      if (taken) return taken;
      const under = categoryNamed(categories, category, addedById);
      if ('refusal' in under) return under;
      return {
        category: under,
        medicine: { ...spelledAsStored(medicines, fields), deleted: false, addedById },
      };
    });
    return isSaved<Parameters<typeof describeBoth>[0]>(result) ? describeBoth(result) : result;
  },

  /**
   * Changes a Medicine that is not deleted, creating its category if none has
   * that name. The text must already be tidied. Without a category or a status,
   * it keeps the one it has.
   */
  async edit(id: string, { category, status, ...fields }: MedicineEdit, editorId: string) {
    type Refusal = 'medicine_exists' | 'medicine_not_found' | MedicineDeleted | CategoryDeleted;
    const result = await repository.change<Refusal>(
      id,
      (medicine, { categories, medicines }) => {
        if (medicine.deleted) return 'medicine_not_found';
        const others = medicines.filter((other) => other.id !== id);
        const taken = detailsRefusal(others, categories, fields);
        if (taken) return taken;
        const under =
          category === undefined
            ? categoryOf(categories, medicine)
            : categoryNamed(categories, category, editorId);
        if ('refusal' in under) return under;
        return {
          category: under,
          medicine: {
            ...spelledAsStored(others, fields),
            status: status ?? medicine.status,
            ...updatedBy(editorId),
          },
        };
      },
    );
    return outcome(result);
  },

  /** Marks a Medicine deleted, keeping its record. */
  async remove(id: string, editorId: string) {
    const result = await repository.change<'medicine_not_found'>(id, (medicine, { categories }) => {
      if (medicine.deleted) return 'medicine_not_found';
      return {
        category: categoryOf(categories, medicine),
        medicine: markedDeleted(true, editorId),
      };
    });
    return outcome(result);
  },

  /** Brings back a deleted Medicine as it was, and its category if that is deleted. */
  async restore(id: string, editorId: string) {
    const result = await repository.change<'medicine_not_deleted'>(
      id,
      (medicine, { categories }) => {
        if (!medicine.deleted) return 'medicine_not_deleted';
        const category = categoryOf(categories, medicine);
        return {
          category,
          categoryChanges: category.deleted ? markedDeleted(false, editorId) : undefined,
          medicine: markedDeleted(false, editorId),
        };
      },
    );
    return outcome(result);
  },

  /** Adds a category with no Medicines. The name must already be tidied. */
  async addCategory(name: string, addedById: string) {
    const result = await repository.addCategory<'category_exists' | CategoryDeleted>(
      (all) => nameRefusal(all, name) ?? { name, deleted: false, addedById },
    );
    // The result is never undefined here, as nothing is looked up by id.
    return categoryOutcome(result);
  },

  /**
   * Renames a category that is not deleted. Its Medicines hold its id, so they
   * stay under it. The name must already be tidied.
   */
  async renameCategory(id: string, name: string, editorId: string) {
    type Refusal = 'category_exists' | 'category_not_found' | CategoryDeleted;
    const result = await repository.changeCategory<Refusal>(
      id,
      (category, { categories }) => {
        if (category.deleted) return 'category_not_found';
        const others = categories.filter((other) => other.id !== id);
        return nameRefusal(others, name) ?? { name, ...updatedBy(editorId) };
      },
    );
    return categoryOutcome(result);
  },

  /**
   * Marks a category deleted, keeping its record. Every Medicine in it,
   * Inactive ones included, must be deleted first.
   */
  async removeCategory(id: string, editorId: string) {
    type Refusal = 'category_has_medicines' | 'category_not_found';
    const result = await repository.changeCategory<Refusal>(id, (category, { medicines }) => {
      if (category.deleted) return 'category_not_found';
      if (medicines.some((medicine) => medicine.categoryId === id && !medicine.deleted)) {
        return 'category_has_medicines';
      }
      return markedDeleted(true, editorId);
    });
    return categoryOutcome(result);
  },

  /** Brings back a deleted category. Its deleted Medicines stay deleted. */
  async restoreCategory(id: string, editorId: string) {
    const result = await repository.changeCategory<'category_not_deleted'>(id, (category) =>
      category.deleted ? markedDeleted(false, editorId) : 'category_not_deleted',
    );
    return categoryOutcome(result);
  },
});

export type MedicineService = ReturnType<typeof medicineService>;
