import type { ServerModule } from '../core/index.ts';
import admin from './admin/index.ts';
import ai from './ai/index.ts';
import billing from './billing/index.ts';
import community from './community/index.ts';
import gamification from './gamification/index.ts';
import learning from './learning/index.ts';
import messaging from './messaging/index.ts';

/**
 * Every module of the server, in start-up order: migrations run and `register` is called in this order.
 * Modules never import each other — they communicate through `ctx.bus` and the HTTP API.
 */
export const modules: ServerModule[] = [learning, community, messaging, gamification, ai, billing, admin];
