// Everything a module may use from the server core. Import from here:
//   import { type ServerModule, AppError, authUser, ok, parseBody, requireAuth } from '../../core/index.ts';
export {
  type Auth,
  type NewUserInput,
  type Registration,
  type RegistrationAttempt,
  type RegistrationGuard,
  type RegistrationGuardResult,
  type SessionMeta,
  CLIENT_HEADER,
  SESSION_COOKIE,
  authUser,
  maybeUser,
  optionalAuth,
  requireAuth,
  requireRole,
  requireTier,
} from './auth.ts';
export { type EventBus, type EventHandler } from './bus.ts';
export { type Config, type ConfigOverrides, type RegistrationMode, type RuntimeEnv, type StripeConfig, NATIVE_ORIGINS, VERSION } from './config.ts';
export {
  type ContentProblem,
  type ContentService,
  type ContentTotals,
  type Curriculum,
  type CurriculumLesson,
  type CurriculumModule,
  type Level,
  type LoadedLesson,
  type LoadedTrack,
  type PlannedLesson,
  type QuizQuestion,
  type TrackCategory,
} from './content.ts';
export { type Ctx } from './ctx.ts';
export { type Db, type Migration, type RunResult, type SqlNamedParams, type SqlParam } from './db.ts';
export { AppError, STATUS_BY_CODE, failure, success } from './errors.ts';
export {
  type App,
  type AppContext,
  type AppEnv,
  type AppMiddleware,
  type RequestSession,
  type ValidationIssue,
  ok,
  parseBody,
  parseParams,
  parseQuery,
  readJson,
  validate,
} from './http.ts';
export { isoFromNow, newId, nowIso, randomToken, sha256Hex } from './ids.ts';
export { type Logger } from './logger.ts';
export { type ServerModule, defineModule } from './module.ts';
export { type PageQuery, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, PageQuerySchema, decodeCursor, encodeCursor, toPage } from './pagination.ts';
export { type RateLimitDecision, type RateLimitOptions, type RateLimiter, rateLimited } from './rate-limit.ts';
export { type Realtime } from './realtime.ts';
export { type FeatureName, type Features, type Stats, type StatsProvider } from './registries.ts';
export { type Secrets } from './secrets.ts';
export { type ContentSecurityPolicy, type CspDirective } from './security.ts';
export { type Setting, type SettingsStore } from './settings.ts';
export { type CreateUserInput, type User, type UserPatch, type UserStatus, type Users, USER_COLUMNS } from './users.ts';
