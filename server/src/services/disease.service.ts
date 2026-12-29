import type { Entity } from '../repositories/repository.js';
import {
  isSaved,
  type Disease,
  type DiseaseRepository,
} from '../repositories/disease.repository.js';

/** A Disease as callers see it. Who added it is recorded, not shown. */
function describe(disease: Entity<Disease>) {
  const { id, name, category, status, deleted } = disease;
  return { id, name, category, status, deleted };
}

export type NewDisease = Pick<Disease, 'name' | 'category' | 'status'>;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The name is that of a Deleted Disease, which restoring would bring back. */
export interface NameDeleted {
  refusal: 'name_deleted';
  disease: ReturnType<typeof describe>;
}

type NameRefusal = 'disease_exists' | NameDeleted;

const nameDeleted = (disease: Entity<Disease>): NameDeleted => ({
  refusal: 'name_deleted',
  disease: describe(disease),
});

/**
 * The fields to save for a Disease among these others, or why they are refused.
 * Names are unique ignoring capitals, counting Inactive and Deleted Diseases. A
 * category one of them has keeps their spelling.
 */
function fieldsToSave(others: Entity<Disease>[], fields: NewDisease) {
  const named = others.find((other) => same(other.name, fields.name));
  if (named) return named.deleted ? nameDeleted(named) : 'disease_exists';
  const stored = others.find((other) => same(other.category, fields.category));
  return { ...fields, category: stored?.category ?? fields.category };
}

/** What is saved to record who changed a Disease, and when. */
const updatedBy = (editorId: string) => ({
  lastUpdatedAt: new Date().toISOString(),
  lastUpdatedById: editorId,
});

/** What a change to one Disease came to: the Disease, or why there is none. */
function outcome<Refusal extends string | NameDeleted>(
  result: Entity<Disease> | Refusal | undefined,
) {
  if (result === undefined) return 'not_found';
  return isSaved<Entity<Disease>>(result) ? describe(result) : result;
}

export const diseaseService = (repository: DiseaseRepository) => ({
  /** Every Disease, deleted ones included. */
  async list() {
    return (await repository.list()).map(describe);
  },

  /** Adds a Disease. The name and category must already be tidied. */
  async add(fields: NewDisease, addedById: string) {
    const result = await repository.add<NameRefusal>((all) => {
      const saved = fieldsToSave(all, fields);
      if (!isSaved<NewDisease>(saved)) return saved;
      return { ...saved, deleted: false, addedById };
    });
    return outcome(result);
  },

  /**
   * Changes a Disease that is not deleted. The name and category must already
   * be tidied.
   */
  async edit(id: string, fields: NewDisease, editorId: string) {
    const result = await repository.change<NameRefusal | 'not_found'>(id, (disease, all) => {
      if (disease.deleted) return 'not_found';
      const saved = fieldsToSave(
        all.filter((other) => other.id !== id),
        fields,
      );
      if (!isSaved<NewDisease>(saved)) return saved;
      return { ...saved, ...updatedBy(editorId) };
    });
    return outcome(result);
  },

  /** Marks a Disease deleted, keeping its record. */
  async remove(id: string, editorId: string) {
    const result = await repository.change<'not_found'>(id, (disease) =>
      disease.deleted ? 'not_found' : { deleted: true, ...updatedBy(editorId) },
    );
    return outcome(result);
  },

  /** Brings back a deleted Disease as it was. */
  async restore(id: string, editorId: string) {
    const result = await repository.change<'not_deleted'>(id, (disease) =>
      disease.deleted ? { deleted: false, ...updatedBy(editorId) } : 'not_deleted',
    );
    return outcome(result);
  },
});

export type DiseaseService = ReturnType<typeof diseaseService>;
