import type { Entity } from '../repositories/repository.js';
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

type MedicineDetails = Pick<Medicine, 'name' | 'strength' | 'form'>;

/** No two Medicines share a name, Strength and Form, ignoring capitals. */
const detailsTaken = (others: Medicine[], details: MedicineDetails) =>
  others.some(
    (other) =>
      same(other.name, details.name) &&
      same(other.strength, details.strength) &&
      same(other.form, details.form),
  );

/**
 * The category of this name, or the fields of one to create. A deleted one
 * cannot have a Medicine put in it.
 */
const categoryNamed = (categories: Entity<MedicineCategory>[], name: string, addedById: string) => {
  const found = categories.find((other) => same(other.name, name));
  if (found?.deleted) return 'category_deleted';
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

/** Category names are unique ignoring capitals, counting deleted ones. */
const nameTaken = (others: MedicineCategory[], name: string) =>
  others.some((other) => same(other.name, name));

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
function categoryOutcome<Refusal extends string>(
  result: Entity<MedicineCategory> | Refusal | undefined,
) {
  if (result === undefined) return 'category_not_found';
  return typeof result === 'string' ? result : describeCategory(result);
}

/** What a change to one Medicine came to: it and its category, or why there is none. */
function outcome<Refusal extends string>(
  result: Parameters<typeof describeBoth>[0] | Refusal | undefined,
) {
  if (result === undefined) return 'medicine_not_found';
  return typeof result === 'string' ? result : describeBoth(result);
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
    type Refusal = 'medicine_exists' | 'category_deleted';
    const result = await repository.add<Refusal>(({ categories, medicines }) => {
      if (detailsTaken(medicines, fields)) return 'medicine_exists';
      const under = categoryNamed(categories, category, addedById);
      if (under === 'category_deleted') return under;
      return {
        category: under,
        medicine: { ...spelledAsStored(medicines, fields), deleted: false, addedById },
      };
    });
    return typeof result === 'string' ? result : describeBoth(result);
  },

  /**
   * Changes a Medicine that is not deleted, creating its category if none has
   * that name. The text must already be tidied. Without a category or a status,
   * it keeps the one it has.
   */
  async edit(id: string, { category, status, ...fields }: MedicineEdit, editorId: string) {
    type Refusal = 'medicine_exists' | 'medicine_not_found' | 'category_deleted';
    const result = await repository.change<Refusal>(
      id,
      (medicine, { categories, medicines }) => {
        if (medicine.deleted) return 'medicine_not_found';
        const others = medicines.filter((other) => other.id !== id);
        if (detailsTaken(others, fields)) return 'medicine_exists';
        const under =
          category === undefined
            ? categoryOf(categories, medicine)
            : categoryNamed(categories, category, editorId);
        if (under === 'category_deleted') return under;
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
    const result = await repository.addCategory<'category_exists'>((all) =>
      nameTaken(all, name) ? 'category_exists' : { name, deleted: false, addedById },
    );
    return typeof result === 'string' ? result : describeCategory(result);
  },

  /**
   * Renames a category that is not deleted. Its Medicines hold its id, so they
   * stay under it. The name must already be tidied.
   */
  async renameCategory(id: string, name: string, editorId: string) {
    const result = await repository.changeCategory<'category_exists' | 'category_not_found'>(
      id,
      (category, { categories }) => {
        if (category.deleted) return 'category_not_found';
        const others = categories.filter((other) => other.id !== id);
        if (nameTaken(others, name)) return 'category_exists';
        return { name, ...updatedBy(editorId) };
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
