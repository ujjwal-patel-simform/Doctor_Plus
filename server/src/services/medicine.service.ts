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

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The stored spelling of a value that differs only in capitals, or the value. */
const storedSpelling = (medicines: Medicine[], field: 'form' | 'drugClass', value: string) =>
  medicines.find((medicine) => same(medicine[field], value))?.[field] ?? value;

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
      const taken = medicines.some(
        (other) =>
          same(other.name, fields.name) &&
          same(other.strength, fields.strength) &&
          same(other.form, fields.form),
      );
      if (taken) return 'medicine_exists';
      return {
        category: categories.find((other) => same(other.name, category)) ?? {
          name: category,
          deleted: false,
          addedById,
        },
        medicine: {
          ...fields,
          form: storedSpelling(medicines, 'form', fields.form),
          drugClass: storedSpelling(medicines, 'drugClass', fields.drugClass),
          deleted: false,
          addedById,
        },
      };
    });
    if (typeof result === 'string') return result;
    return {
      medicine: describeMedicine(result.medicine),
      category: describeCategory(result.category),
    };
  },
});

export type MedicineService = ReturnType<typeof medicineService>;
