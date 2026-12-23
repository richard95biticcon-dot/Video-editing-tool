export const LOG_LEVELS = ['debug', 'info', 'warn', 'error', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
  /** A logger whose lines are tagged with `[scope]` — modules should use `ctx.log.child('<module>')`. */
  child(scope: string): Logger;
}

export type LogSink = (level: Exclude<LogLevel, 'silent'>, line: string) => void;

const consoleSink: LogSink = (level, line) => {
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
};

/** Error objects do not survive JSON.stringify; keep the useful parts (never the request, never secrets). */
function serializeField(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  return value;
}

function formatFields(fields: Record<string, unknown> | undefined): string {
  if (!fields) return '';
  const entries = Object.entries(fields);
  if (entries.length === 0) return '';
  const out: Record<string, unknown> = {};
  for (const [key, value] of entries) out[key] = serializeField(value);
  try {
    return ` ${JSON.stringify(out)}`;
  } catch {
    return ' {"log":"unserializable fields"}';
  }
}

export function createLogger(level: LogLevel, sink: LogSink = consoleSink, scope = ''): Logger {
  const threshold = LOG_LEVELS.indexOf(level);
  const write = (lineLevel: Exclude<LogLevel, 'silent'>, message: string, fields?: Record<string, unknown>): void => {
    if (LOG_LEVELS.indexOf(lineLevel) < threshold) return;
    const tag = scope ? ` [${scope}]` : '';
    sink(lineLevel, `${new Date().toISOString()} ${lineLevel.toUpperCase().padEnd(5)}${tag} ${message}${formatFields(fields)}`);
  };
  return {
    debug: (message, fields) => write('debug', message, fields),
    info: (message, fields) => write('info', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    error: (message, fields) => write('error', message, fields),
    child: (childScope) => createLogger(level, sink, scope ? `${scope}:${childScope}` : childScope),
  };
}
