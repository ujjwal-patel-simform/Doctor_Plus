import type { RequestHandler, Response } from 'express';
import type { EditDiseaseInput, NewDiseaseInput } from '../routes/disease.routes.js';
import type { DiseaseService } from '../services/disease.service.js';

const REFUSALS = {
  disease_exists: 'Disease already exists.',
  not_found: 'That Disease was not found.',
};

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
    send(res, await service.add(body, id), 201);
  };

  const edit: RequestHandler = async (_req, res) => {
    const { params, body } = res.locals['input'] as EditDiseaseInput;
    const { id } = res.locals['user'] as { id: string };
    send(res, await service.edit(params.diseaseId, body, id));
  };

  return { list, add, edit };
};

export type DiseaseController = ReturnType<typeof diseaseController>;
