import type { RequestHandler, Response } from 'express';
import type {
  CategoryInput,
  EditMedicineInput,
  MedicineInput,
  NewCategoryInput,
  NewMedicineInput,
  RenameCategoryInput,
} from '../routes/medicine.routes.js';
import type {
  CategoryDeleted,
  MedicineDeleted,
  MedicineService,
} from '../services/medicine.service.js';
import { may, type Rights } from '../services/rights.js';

const REFUSALS = {
  medicine_exists: 'Medicine already exists.',
  category_exists: 'Category already exists.',
  category_has_medicines: 'Move or delete its medicines first.',
  category_not_deleted: 'That category has already been restored.',
  category_not_found: 'That category was not found.',
  medicine_not_found: 'That medicine was not found.',
  medicine_not_deleted: 'That medicine has already been restored.',
};

type Deleted = MedicineDeleted | CategoryDeleted;

/** What is said when what was entered belongs to something deleted. */
const DELETED = {
  medicine_deleted: {
    add: 'This medicine was deleted. Restore it instead.',
    editCode: 'deleted_medicine_details',
    edit: 'A deleted medicine has these details. Restore it or change them.',
    askCode: 'medicine_deleted_ask',
  },
  category_deleted: {
    add: 'This category was deleted. Restore it instead.',
    editCode: 'deleted_category_name',
    edit: 'A deleted category has this name. Restore it or choose another.',
    askCode: 'category_deleted_ask',
  },
};

/** Answers that something deleted has it, and what the caller can do about it. */
function sendDeleted(res: Response, { refusal, ...records }: Deleted, doing: 'add' | 'edit') {
  const user = res.locals['user'] as { rights: Rights };
  const said = DELETED[refusal];
  let error: object = {
    code: said.askCode,
    message: 'This was deleted. Ask someone who can restore it.',
  };
  if (may(user, 'delete', 'medicine-master')) {
    error =
      doing === 'add'
        ? // With the records, so that it can be restored from the popup.
          { code: refusal, message: said.add, ...records }
        : { code: said.editCode, message: said.edit };
  }
  res.status(409).json({ error });
}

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

/** As `send`, for a save of what was entered, which something deleted may have. */
function sendSaved(
  res: Response,
  saved: object | keyof typeof REFUSALS | Deleted,
  doing: 'add' | 'edit',
) {
  if (typeof saved === 'object' && 'refusal' in saved) sendDeleted(res, saved as Deleted, doing);
  else send(res, saved, doing === 'add' ? 201 : 200);
}

export const medicineController = (service: MedicineService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list());
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewMedicineInput;
    const { id } = res.locals['user'] as { id: string };
    sendSaved(res, await service.add(body, id), 'add');
  };

  const edit: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as EditMedicineInput;
    const { id } = res.locals['user'] as { id: string };
    sendSaved(res, await service.edit(params.medicineId, body, id), 'edit');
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
    sendSaved(res, await service.addCategory(body.name, id), 'add');
  };

  const renameCategory: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as RenameCategoryInput;
    const { id } = res.locals['user'] as { id: string };
    sendSaved(res, await service.renameCategory(params.categoryId, body.name, id), 'edit');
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
