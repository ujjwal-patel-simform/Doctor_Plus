import { Router } from 'express';
import { z } from 'zod';
import type { DiseaseController } from '../controllers/disease.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';

/** Required text, trimmed, with runs of spaces made one. */
const text = (missing: string) =>
  z
    .string({ error: missing })
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, missing).max(100, 'Use 100 characters or fewer.'));

const newDisease = z.strictObject({
  name: text('Enter a name.'),
  category: text('Enter a category.'),
  status: z.enum(['active', 'inactive'], { error: 'Choose active or inactive.' }).default('active'),
});

export interface NewDiseaseInput {
  body: z.infer<typeof newDisease>;
}

export function diseaseRoutes(controller: DiseaseController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.post(
    '/',
    requireRight('add', 'disease-master'),
    validate({ body: newDisease }),
    controller.add,
  );
  return router;
}
