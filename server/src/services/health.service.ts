import type { HealthRepository } from '../repositories/health.repository.js';

export interface Health {
  status: 'ok' | 'degraded';
  storage: 'ok' | 'error';
  time: string;
}

export const healthService = (repository: HealthRepository) => ({
  async check(): Promise<Health> {
    const time = new Date().toISOString();
    try {
      await repository.storageReadable();
      return { status: 'ok', storage: 'ok', time };
    } catch (error) {
      console.error('Storage check failed:', (error as Error).message);
      return { status: 'degraded', storage: 'error', time };
    }
  },
});

export type HealthService = ReturnType<typeof healthService>;
