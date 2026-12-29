import type { RequestHandler, Response } from 'express';
import type { DiseaseInput, EditDiseaseInput, NewDiseaseInput } from '../routes/disease.routes.js';
import type { DiseaseService, NameDeleted } from '../services/disease.service.js';
import { may, type Rights } from '../services/rights.js';

const REFUSALS = {
  disease_exists: 'Disease already exists.',
  not_found: 'That Disease was not found.',
  not_deleted: 'That Disease has already been restored.',
};

/** Whoever cannot restore a Deleted Disease is told the same, adding or editing. */
const ASK_TO_RESTORE = {
  code: 'disease_deleted_ask',
  message: 'This disease was deleted. Ask someone who can restore it.',
};

/** Answers that a Deleted Disease has the name, and what the caller can do about it. */
function sendNameDeleted(res: Response, { disease }: NameDeleted, doing: 'add' | 'edit') {
  const user = res.locals['user'] as { rights: Rights };
  let error: object = ASK_TO_RESTORE;
  if (may(user, 'delete', 'disease-master')) {
    error =
      doing === 'add'
        ? // With the Disease, so that it can be restored from the popup.
          {
            code: 'disease_deleted',
            message: 'This disease was deleted. Restore it instead.',
            disease,
          }
        : {
            code: 'deleted_disease_name',
            message: 'A deleted disease has this name. Restore it or choose another.',
          };
  }
  res.status(409).json({ error });
}

/** Answers with the Disease, or with why there is none. */
function send(res: Response, disease: object | keyof typeof REFUSALS, status = 200) {
  if (typeof disease !== 'string') {
    res.status(status).json(disease);
    return;
  }
  res
    .status(disease === 'not_found' ? 404 : 409)
    .json({ error: { code: disease, message: REFUSALS[disease] } });
}

export const diseaseController = (service: DiseaseService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json({ diseases: await service.list() });
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewDiseaseInput;
    const { id } = res.locals['user'] as { id: string };
    const result = await service.add(body, id);
    if (typeof result === 'object' && 'refusal' in result) sendNameDeleted(res, result, 'add');
    else send(res, result, 201);
  };

  const edit: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as EditDiseaseInput;
    const { id } = res.locals['user'] as { id: string };
    const result = await service.edit(params.diseaseId, body, id);
    if (typeof result === 'object' && 'refusal' in result) sendNameDeleted(res, result, 'edit');
    else send(res, result);
  };

  const remove: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as DiseaseInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.remove(params.diseaseId, id));
  };

  const restore: RequestHandler = async (_req, res) => {
    const { params } = res.locals['input'] as DiseaseInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.restore(params.diseaseId, id));
  };

  return { list, add, edit, remove, restore };
};

export type DiseaseController = ReturnType<typeof diseaseController>;
