import type { RequestHandler, Response } from 'express';
import type {
  CategoryInput,
  EditMedicineInput,
  MedicineInput,
  NewCategoryInput,
  NewMedicineInput,
  RenameCategoryInput,
} from '../routes/medicine.routes.js';
import type { MedicineService } from '../services/medicine.service.js';

const REFUSALS = {
  medicine_exists: 'Medicine already exists.',
  category_exists: 'Category already exists.',
  category_deleted: 'This category was deleted.',
  category_has_medicines: 'Move or delete its medicines first.',
  category_not_deleted: 'That category has already been restored.',
  category_not_found: 'That category was not found.',
  medicine_not_found: 'That medicine was not found.',
  medicine_not_deleted: 'That medicine has already been restored.',
};

/** Answers with what was saved, or with why nothing was. */
function send(res: Response, saved: object | keyof typeof REFUSALS, status = 200) {
  if (typeof saved !== 'string') {
    res.status(status).json(saved);
    return;
  }
  const missing = saved === 'category_not_found' || saved === 'medicine_not_found';
  // The client knows these by the same codes for every kind of item.
  const restored = saved === 'medicine_not_deleted' || saved === 'category_not_deleted';
  const code = missing ? 'not_found' : restored ? 'not_deleted' : saved;
  res.status(missing ? 404 : 409).json({ error: { code, message: REFUSALS[saved] } });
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

  const edit: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as EditMedicineInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.edit(params.medicineId, body, id));
  };

  const remove: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as MedicineInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.remove(params.medicineId, id));
  };

  const restore: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as MedicineInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.restore(params.medicineId, id));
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

  const removeCategory: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as CategoryInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.removeCategory(params.categoryId, id));
  };

  const restoreCategory: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as CategoryInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.restoreCategory(params.categoryId, id));
  };

  return {
    ...{ list, add, edit, remove, restore },
    ...{ addCategory, renameCategory, removeCategory, restoreCategory },
  };
};

export type MedicineController = ReturnType<typeof medicineController>;
