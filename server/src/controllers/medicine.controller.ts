import type { RequestHandler, Response } from 'express';
import type {
  NewCategoryInput,
  NewMedicineInput,
  RenameCategoryInput,
} from '../routes/medicine.routes.js';
import type { MedicineService } from '../services/medicine.service.js';

const REFUSALS = {
  medicine_exists: 'Medicine already exists.',
  category_exists: 'Category already exists.',
  not_found: 'That category was not found.',
};

/** Answers with what was saved, or with why nothing was. */
function send(res: Response, saved: object | keyof typeof REFUSALS, status = 200) {
  if (typeof saved !== 'string') {
    res.status(status).json(saved);
    return;
  }
  res
    .status(saved === 'not_found' ? 404 : 409)
    .json({ error: { code: saved, message: REFUSALS[saved] } });
}

export const medicineController = (service: MedicineService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list());
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewMedicineInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.add(body, id), 201);
  };

  const addCategory: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewCategoryInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.addCategory(body.name, id), 201);
  };

  const renameCategory: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as RenameCategoryInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.renameCategory(params.categoryId, body.name, id));
  };

  return { list, add, addCategory, renameCategory };
};

export type MedicineController = ReturnType<typeof medicineController>;
