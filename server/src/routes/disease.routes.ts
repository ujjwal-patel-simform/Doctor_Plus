import { Router } from 'express';
import { z } from 'zod';
import type { DiseaseController } from '../controllers/disease.controller.js';
import { requireRight } from '../middleware/require-right.js';
import { validate } from '../middleware/validate.js';
import { requiredText, status } from './fields.js';

const newDisease = z.strictObject({
  name: requiredText('Enter a name.'),
  category: requiredText('Enter a category.'),
  status: status.default('active'),
});

/** The status has no default here, so that an Inactive Disease is not made Active unasked. */
const diseaseDetails = newDisease.extend({ status });
const diseaseParams = z.strictObject({ diseaseId: z.string().max(100) });

export interface NewDiseaseInput {
  body: z.infer<typeof newDisease>;
}

export interface DiseaseInput {
  params: z.infer<typeof diseaseParams>;
}

export interface EditDiseaseInput extends DiseaseInput {
  body: z.infer<typeof diseaseDetails>;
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
  router.put(
    '/:diseaseId',
    requireRight('edit', 'disease-master'),
    validate({ params: diseaseParams, body: diseaseDetails }),
    controller.edit,
  );
  router.delete(
    '/:diseaseId',
    requireRight('delete', 'disease-master'),
    validate({ params: diseaseParams }),
    controller.remove,
  );
  router.post(
    '/:diseaseId/restore',
    requireRight('delete', 'disease-master'),
    validate({ params: diseaseParams }),
    controller.restore,
  );
  return router;
}
