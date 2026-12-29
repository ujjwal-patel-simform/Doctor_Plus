import type { RequestHandler } from 'express';
import type { NewDiseaseInput } from '../routes/disease.routes.js';
import type { DiseaseService } from '../services/disease.service.js';

const REFUSALS = { disease_exists: 'Disease already exists.' };

export const diseaseController = (service: DiseaseService) => {
  const list: RequestHandler = async (_req, res) => {
    res.json({ diseases: await service.list() });
  };

  const add: RequestHandler = async (_req, res) => {
    const { body } = res.locals['input'] as NewDiseaseInput;
    const { id } = res.locals['user'] as { id: string };
    const disease = await service.add(body, id);
    if (typeof disease === 'string') {
      res.status(409).json({ error: { code: disease, message: REFUSALS[disease] } });
    } else {
      res.status(201).json(disease);
    }
  };

  return { list, add };
};

export type DiseaseController = ReturnType<typeof diseaseController>;
