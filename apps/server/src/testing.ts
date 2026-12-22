/** Shared by the tests: throw-away folders and small waits. */
import type { ServerEvent } from '@cutroom/core';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { afterAll } from 'vitest';
import { EventHub } from './events';

export function tempDir(label: string): string {
  const base = process.env.CUTROOM_TEST_TMP ?? tmpdir();
  mkdirSync(base, { recursive: true });
  const folder = mkdtempSync(join(base, `cutroom-${label}-`));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/** Polls until the check returns something truthy. */
export async function until<T>(check: () => T | Promise<T>, what: string, ms = 20_000): Promise<NonNullable<Awaited<T>>> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value as NonNullable<Awaited<T>>;
    if (Date.now() > end) throw new Error(`Waited ${ms} ms for ${what}.`);
    await wait(20);
  }
}

export function recorder(): { hub: EventHub; events: ServerEvent[] } {
  const hub = new EventHub();
  const events: ServerEvent[] = [];
  hub.subscribe((event) => events.push(structuredClone(event)));
  return { hub, events };
}
