/**
 * The program another assistant starts to be connected ("scripts/mcp.mjs"). One message per line comes in, one per line goes
 * out, and nothing else may be written to the output. It passes calls on to the server that is running, if there is one.
 */
import type { OutsideAnswer } from '@cutroom/core';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { ROOT, type readConfig } from '../config';
import { outsideFile, readSaved, type Saved } from './desk';
import { createSession, type Host } from './protocol';
import { OWN_TOOLS } from './tools';

const failed = (text: string): OutsideAnswer => ({ text, failed: true });

const saved = (dataDir: string): Promise<Saved | null> => readFile(outsideFile(dataDir), 'utf8').then((text) => readSaved(JSON.parse(text))).catch(() => null);

export function hostFor({ dataDir, version }: Pick<ReturnType<typeof readConfig>, 'dataDir' | 'version'>): Host {
  return {
    version,
    // Read afresh every time: an update of the app brings new tools.
    tools: async () => [...OWN_TOOLS, ...((await saved(dataDir))?.tools ?? [])],
    async call(client, name, input, signal) {
      const known = await saved(dataDir);
      if (!known?.on) return failed('Cutroom does not take calls from other assistants yet. The person can allow it in Cutroom under Settings, Other assistants.');
      const port = await readFile(join(dataDir, 'server.lock'), 'utf8').then((text) => (JSON.parse(text) as { port?: number }).port).catch(() => undefined);
      const notRunning = failed(`Cutroom is not running. It is started with "npm start" in ${ROOT} and keeps running until it is stopped.`);
      if (!port) return notRunning;
      try {
        const response = await fetch(`http://127.0.0.1:${port}/outside/call`, {
          method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${known.token}` }, body: JSON.stringify({ client, name, input }),
        });
        const body = (await response.json()) as OutsideAnswer & { error?: { message: string; hint?: string } };
        return body.error ? failed([body.error.message, body.error.hint].filter(Boolean).join(' ')) : body;
      } catch (error) {
        if (signal.aborted) return failed('Stopped.');
        // After a crash the file with the port is still there.
        return (error as { cause?: { code?: string } }).cause?.code === 'ECONNREFUSED' ? notRunning : failed(`Cutroom did not answer: ${(error as Error).message}`);
      }
    },
  };
}

/** Answers until the input ends, which is how the other side says goodbye. */
export async function serveLines(host: Host, input: Readable, output: Writable): Promise<void> {
  const session = createSession(host);
  const open = new Set<Promise<void>>();
  const answer = async (line: string): Promise<void> => {
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      output.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'This line is not JSON.' } })}\n`);
      return;
    }
    const replies = await Promise.all((Array.isArray(message) ? message : [message]).map(session));
    const due = replies.filter((reply) => reply !== null);
    if (due.length) output.write(`${JSON.stringify(Array.isArray(message) ? due : due[0])}\n`);
  };
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const work = answer(line).finally(() => open.delete(work));
    open.add(work);
  }
  await Promise.all(open);
}
