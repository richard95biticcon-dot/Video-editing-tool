import type { PublicConfig } from '@guild/shared';
import type { Logger } from './logger.ts';

export type FeatureName = keyof PublicConfig['features'];

export interface Features {
  /**
   * Declares whether a platform feature is available. Pass a function when the answer can change at runtime
   * (e.g. an admin adds or removes the platform AI connection) — it is evaluated on every read.
   */
  set(name: FeatureName, enabled: boolean | (() => boolean)): void;
  get(name: FeatureName): boolean;
  all(): PublicConfig['features'];
}

export function createFeatures(log: Logger): Features {
  const flags: Record<FeatureName, boolean | (() => boolean)> = { ai: false, billing: false };
  const read = (name: FeatureName): boolean => {
    const flag = flags[name];
    if (typeof flag !== 'function') return flag;
    try {
      return flag() === true;
    } catch (err) {
      log.error(`Feature flag "${name}" failed to evaluate`, { error: err });
      return false;
    }
  };
  return {
    set(name, enabled) {
      flags[name] = enabled;
    },
    get: read,
    all: () => ({ ai: read('ai'), billing: read('billing') }),
  };
}

export type StatsProvider = () => Record<string, number>;

export interface Stats {
  /** Registers a named group of counters for the admin overview, e.g. `stats.register('community', () => ({ posts }))`. */
  register(name: string, provider: StatsProvider): void;
  /** Evaluates every provider. A provider that throws contributes an empty group and is logged. */
  collect(): Record<string, Record<string, number>>;
  names(): string[];
}

export function createStats(log: Logger): Stats {
  const providers = new Map<string, StatsProvider>();
  return {
    register(name, provider) {
      if (providers.has(name)) throw new Error(`Stats group "${name}" is already registered`);
      providers.set(name, provider);
    },
    collect() {
      const out: Record<string, Record<string, number>> = {};
      for (const [name, provider] of providers) {
        try {
          out[name] = provider();
        } catch (err) {
          log.error(`Stats provider "${name}" failed`, { error: err });
          out[name] = {};
        }
      }
      return out;
    },
    names: () => [...providers.keys()],
  };
}
