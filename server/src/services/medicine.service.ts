import type { Entity } from '../repositories/repository.js';
import type {
  Medicine,
  MedicineCategory,
  MedicineList,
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

/** The category of this name, or the fields of one to create. */
const categoryNamed = (categories: Entity<MedicineCategory>[], name: string, addedById: string) =>
  categories.find((other) => same(other.name, name)) ?? { name, deleted: false, addedById };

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

/** The change that marks a Medicine deleted or not, leaving its category as it is. */
const markDeleted = (
  medicine: Medicine,
  { categories }: MedicineList,
  deleted: boolean,
  editorId: string,
) => ({
  category: categoryOf(categories, medicine),
  medicine: { deleted, ...updatedBy(editorId) },
});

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
    const result = await repository.add<'medicine_exists'>(({ categories, medicines }) => {
      if (detailsTaken(medicines, fields)) return 'medicine_exists';
      return {
        category: categoryNamed(categories, category, addedById),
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
    const result = await repository.change<'medicine_exists' | 'medicine_not_found'>(
      id,
      (medicine, { categories, medicines }) => {
        if (medicine.deleted) return 'medicine_not_found';
        const others = medicines.filter((other) => other.id !== id);
        if (detailsTaken(others, fields)) return 'medicine_exists';
        return {
          category:
            category === undefined
              ? categoryOf(categories, medicine)
              : categoryNamed(categories, category, editorId),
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
    const result = await repository.change<'medicine_not_found'>(id, (medicine, list) =>
      medicine.deleted ? 'medicine_not_found' : markDeleted(medicine, list, true, editorId),
    );
    return outcome(result);
  },

  /** Brings back a deleted Medicine as it was. */
  async restore(id: string, editorId: string) {
    const result = await repository.change<'medicine_not_deleted'>(id, (medicine, list) =>
      medicine.deleted ? markDeleted(medicine, list, false, editorId) : 'medicine_not_deleted',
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
      (category, all) => {
        if (category.deleted) return 'category_not_found';
        const others = all.filter((other) => other.id !== id);
        if (nameTaken(others, name)) return 'category_exists';
        return { name, ...updatedBy(editorId) };
      },
    );
    if (result === undefined) return 'category_not_found';
    return typeof result === 'string' ? result : describeCategory(result);
  },
});

export type MedicineService = ReturnType<typeof medicineService>;
