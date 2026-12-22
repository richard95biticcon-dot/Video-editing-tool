import { readConfig } from './config';
import { toServerError } from './errors';
import { startServer } from './server';

/** Starts the server and stops it in order when the terminal asks for it. */
export async function main(options: { findPort?: boolean } = {}): Promise<string> {
  const running = await startServer(readConfig(), options);
  let stopping = false;
  const stop = () => {
    // Asked twice: someone is in a hurry. Everything on disk is safe at any moment.
    if (stopping) process.exit(1);
    stopping = true;
    void running.close().catch((error) => console.error('Closing failed:', error)).finally(() => process.exit(0));
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, stop);
  // One request that went wrong must not end an export or an import that is under way.
  process.on('unhandledRejection', (error) => console.error('Something went wrong in the background:', error));
  process.on('uncaughtException', (error) => console.error('Something went wrong in the background:', error));
  return running.url;
}

if (import.meta.main ?? process.argv[1]?.endsWith('index.ts')) {
  main().then(
    (url) => console.warn(`Cutroom server is running at ${url}`),
    (error) => {
      const { message, hint } = toServerError(error);
      console.error([message, hint].filter(Boolean).join(' '));
      process.exit(1);
    },
  );
}
