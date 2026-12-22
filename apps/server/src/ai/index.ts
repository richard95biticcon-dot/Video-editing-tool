import { Hono } from 'hono';
import type { CreateAi } from '../contracts';

export const createAi: CreateAi = async () => ({
  routes: new Hono(),
  keys: { get: () => null },
  spend: { record: async () => {}, check: () => {} },
});
