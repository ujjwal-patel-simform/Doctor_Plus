import type { RequestHandler } from 'express';
import type { NewMedicineInput } from '../routes/medicine.routes.js';
import type { MedicineService } from '../services/medicine.service.js';

const REFUSALS = {
  medicine_exists: 'Medicine already exists.',
};

export const medicineController = (service: MedicineService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list());
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewMedicineInput;
    const { id } = res.locals['user'] as { id: string };
    const result = await service.add(body, id);
    if (typeof result === 'string') {
      res.status(409).json({ error: { code: result, message: REFUSALS[result] } });
    } else {
      res.status(201).json(result);
    }
  };

  return { list, add };
};

export type MedicineController = ReturnType<typeof medicineController>;
