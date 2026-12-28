import type { RequestHandler } from 'express';
import type { HealthService } from '../services/health.service.js';

export const healthController = (service: HealthService) => {
  const get: RequestHandler = async (_req, res) => {
    const health = await service.check();
    res.status(health.status === 'ok' ? 200 : 503).json(health);
  };
  return { get };
};

export type HealthController = ReturnType<typeof healthController>;
