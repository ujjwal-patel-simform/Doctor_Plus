import { Router } from 'express';
import { z } from 'zod';
import type { MedicineController } from '../controllers/medicine.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';
import { medicineForm, optionalText, requiredText, status } from './fields.js';

const newMedicine = z.strictObject({
  name: requiredText('Enter a name.'),
  category: requiredText('Enter a category.'),
  strength: optionalText(),
  form: medicineForm(),
  drugClass: optionalText(),
  status: status.default('active'),
});

/**
 * The category and status may be left out here, and are then kept. So an Inactive
 * Medicine is not made Active unasked, nor an old category name brought back.
 */
const medicineDetails = newMedicine.extend({
  category: newMedicine.shape.category.optional(),
  status: status.optional(),
});
const medicineParams = z.strictObject({ medicineId: z.string().max(100) });
const categoryName = z.strictObject({ name: requiredText('Enter a name.') });
const categoryParams = z.strictObject({ categoryId: z.string().max(100) });

export interface NewCategoryInput {
  body: z.infer<typeof categoryName>;
}

export interface RenameCategoryInput extends NewCategoryInput {
  params: z.infer<typeof categoryParams>;
}

export interface CategoryInput {
  params: z.infer<typeof categoryParams>;
}

export interface NewMedicineInput {
  body: z.infer<typeof newMedicine>;
}

export interface MedicineInput {
  params: z.infer<typeof medicineParams>;
}

export interface EditMedicineInput extends MedicineInput {
  body: z.infer<typeof medicineDetails>;
}

export function medicineRoutes(controller: MedicineController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.post(
    '/',
    requireRight('add', 'medicine-master'),
    validate({ body: newMedicine }),
    controller.add,
  );
  router.post(
    '/categories',
    requireRight('add', 'medicine-master'),
    validate({ body: categoryName }),
    controller.addCategory,
  );
  router.put(
    '/categories/:categoryId',
    requireRight('edit', 'medicine-master'),
    validate({ params: categoryParams, body: categoryName }),
    controller.renameCategory,
  );
  router.delete(
    '/categories/:categoryId',
    requireRight('delete', 'medicine-master'),
    validate({ params: categoryParams }),
    controller.removeCategory,
  );
  router.post(
    '/categories/:categoryId/restore',
    requireRight('delete', 'medicine-master'),
    validate({ params: categoryParams }),
    controller.restoreCategory,
  );
  router.put(
    '/:medicineId',
    requireRight('edit', 'medicine-master'),
    validate({ params: medicineParams, body: medicineDetails }),
    controller.edit,
  );
  router.delete(
    '/:medicineId',
    requireRight('delete', 'medicine-master'),
    validate({ params: medicineParams }),
    controller.remove,
  );
  router.post(
    '/:medicineId/restore',
    requireRight('delete', 'medicine-master'),
    validate({ params: medicineParams }),
    controller.restore,
  );
  return router;
}
