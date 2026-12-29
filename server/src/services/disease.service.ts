import type { Entity } from '../repositories/repository.js';
import type { Disease, DiseaseRepository } from '../repositories/disease.repository.js';

/** A Disease as callers see it. Who added it is recorded, not shown. */
function describe(disease: Entity<Disease>) {
  const { id, name, category, status, deleted } = disease;
  return { id, name, category, status, deleted };
}

export type NewDisease = Pick<Disease, 'name' | 'category' | 'status'>;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const diseaseService = (repository: DiseaseRepository) => ({
  /** Every Disease, deleted ones included. */
  async list() {
    return (await repository.list()).map(describe);
  },

  /**
   * Adds a Disease. The name and category must already be tidied. Names are
   * unique ignoring capitals, counting Inactive and Deleted Diseases. A category
   * already stored keeps its spelling.
   */
  async add(fields: NewDisease, addedById: string) {
    const result = await repository.add<'disease_exists'>((all) => {
      if (all.some((other) => same(other.name, fields.name))) return 'disease_exists';
      const stored = all.find((other) => same(other.category, fields.category));
      const category = stored?.category ?? fields.category;
      return { ...fields, category, deleted: false, addedById };
    });
    return typeof result === 'string' ? result : describe(result);
  },
});

export type DiseaseService = ReturnType<typeof diseaseService>;
