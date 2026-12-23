// Helpers of the smoke test that are worth testing on their own (smoke-support.test.mjs).
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

/**
 * Copies the logs of each temporary profile (`<profile>/logs`: desktop.log, server.log) into `destination`, one
 * folder per profile, and returns the folders written. The smoke test calls this when a run failed, before it
 * deletes the profiles: the embedded server's log is where a start-up failure is explained.
 * @param {readonly string[]} profiles
 * @param {string} destination
 * @returns {string[]}
 */
export function keepLogs(profiles, destination) {
  const kept = [];
  for (const profile of profiles) {
    const logs = join(profile, 'logs');
    if (!existsSync(logs) || readdirSync(logs).length === 0) continue;
    const target = join(destination, basename(profile));
    mkdirSync(target, { recursive: true });
    cpSync(logs, target, { recursive: true });
    kept.push(target);
  }
  return kept;
}
