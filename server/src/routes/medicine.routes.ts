import { Router } from 'express';
import { z } from 'zod';
import type { MedicineController } from '../controllers/medicine.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';
import { optionalText, requiredText, status } from './fields.js';

const newMedicine = z.strictObject({
  name: requiredText('Enter a name.'),
  category: requiredText('Enter a category.'),
  strength: optionalText(),
  form: optionalText(),
  drugClass: optionalText(),
  status: status.default('active'),
});

export interface NewMedicineInput {
  body: z.infer<typeof newMedicine>;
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
  return router;
}
