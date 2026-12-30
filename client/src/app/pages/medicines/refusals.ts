import { ApiService, MedicineCategory } from '../../core/api.service';
import { Confirmation } from '../../shared/confirm/confirm';

/** Refusals because another Medicine, deleted or not, has these details. */
export const MEDICINE_TAKEN = new Set<unknown>([
  'medicine_exists',
  'medicine_deleted',
  'deleted_medicine_details',
  'medicine_deleted_ask',
]);

/** Refusals because another category, deleted or not, has this name. */
export const CATEGORY_TAKEN = new Set<unknown>([
  'category_exists',
  'category_deleted',
  'deleted_category_name',
  'category_deleted_ask',
]);

/** What is asked before a deleted category is restored. */
export const restoreCategoryQuestion = (
  api: ApiService,
  { id, name }: MedicineCategory,
): Confirmation<MedicineCategory> => ({
  heading: 'Restore category',
  text: `Restore ${name}? Its deleted medicines stay deleted.`,
  request: () => api.restoreMedicineCategory(id),
});
