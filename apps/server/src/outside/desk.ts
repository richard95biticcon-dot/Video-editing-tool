/**
 * Where assistants outside of the app hand in their calls. They bring their own thinking; the window in front does the work
 * with the copilot's tools, so the person sees everything, can undo it, and is the one who answers questions about money.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import type { OfferedTool, OutsideAnswer, OutsideStatus, ServerEvent, WindowMessage } from '@cutroom/core';
import { JsonFile } from '../ai/store';
import { DEFAULT_DATA, ROOT } from '../config';
import { ServerError, type Config } from '../contracts';
import type { EventHub } from '../events';

export interface Saved {
  on: boolean;
  /** Only programs that may read this user's files can know it. */
  token: string;
  /** What the window offered last, for assistants that ask while no window is open. */
  tools: OfferedTool[];
}

export const outsideFile = (dataDir: string): string => join(dataDir, 'outside.json');

export function readSaved(saved: unknown): Saved {
  const { on, token, tools } = (saved ?? {}) as Partial<Saved>;
  if (typeof token !== 'string' || token.length < 32) throw new Error('Not usable.');
  return { on: on === true, token, tools: Array.isArray(tools) ? tools : [] };
}

interface Window {
  send: (event: ServerEvent) => void;
  projectId: string | null;
  /** Counts up; the highest was in front last. */
  turn: number;
}

interface Running {
  window: Window;
  answer: Promise<OutsideAnswer>;
  settle: (answer: OutsideAnswer) => void;
  /** What it waits for, when that is a person. */
  waiting: string | null;
  /** When somebody last asked for the answer. */
  askedAt: number;
}

/** Programs give up on an answer after a minute or a few. Before that they are told how to go on waiting. */
const PATIENCE_MS = 45_000;
/** An answer nobody comes back for is let go of after this. */
const REMEMBERED_MS = 30 * 60_000;

const failed = (text: string): OutsideAnswer => ({ text, failed: true });

export class Desk {
  private readonly windows = new Set<Window>();
  private readonly running = new Map<string, Running>();
  private readonly arrivals = new Set<() => void>();
  private turn = 0;
  private last: OutsideStatus['last'] = null;

  private constructor(
    private readonly file: JsonFile<Saved>,
    private readonly config: Config,
    private readonly events: EventHub,
    private readonly patienceMs: number,
  ) {}

  static async open(config: Config, events: EventHub, patienceMs = PATIENCE_MS): Promise<Desk> {
    const fresh: Saved = { on: false, token: randomBytes(32).toString('hex'), tools: [] };
    return new Desk(await JsonFile.open(outsideFile(config.dataDir), fresh, readSaved, 0o600), config, events, patienceMs);
  }

  status(): OutsideStatus {
    const { dataDir } = this.config;
    // The full path of Node, because programs with windows do not know the paths a terminal knows.
    return {
      on: this.file.value.on, last: this.last,
      command: { program: process.execPath, args: [join(ROOT, 'scripts/mcp.mjs')], env: dataDir === DEFAULT_DATA ? {} : { CUTROOM_DATA: dataDir } },
    };
  }

  async turnOn(on: boolean): Promise<OutsideStatus> {
    // A new token locks out whoever knew the last one.
    await this.file.update((saved) => ({ ...saved, on, ...(on && !saved.on ? { token: randomBytes(32).toString('hex') } : {}) }));
    if (!on) for (const [callId, { settle }] of this.running) {
      this.stop(callId);
      settle(failed('The person has switched off other assistants in Cutroom.'));
    }
    return this.tell();
  }

  /** Throws unless the caller has the token. */
  check(authorization: string | undefined): void {
    const { on, token } = this.file.value;
    const [given, wanted] = [Buffer.from(authorization ?? ''), Buffer.from(`Bearer ${token}`)];
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new ServerError('forbidden', 'This program may not work in Cutroom.', 'Connect it again: Settings, Other assistants.', 401);
    if (!on) throw new ServerError('off', 'Other assistants are switched off in Cutroom.', 'The person can switch them on in Cutroom under Settings, Other assistants.', 403);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Windows

  /** A window has connected. What it returns takes in what the window says, and hears when it is gone. */
  join(send: Window['send']): { hear: (message: WindowMessage) => void; leave: () => void } {
    const window: Window = { send, projectId: null, turn: 0 };
    return {
      hear: (message) => {
        if (message.type === 'window') this.welcome(window, message);
        else if (message.type === 'answer') this.running.get(message.callId)?.settle(message.answer);
        else if (message.type === 'waiting') {
          const call = this.running.get(message.callId);
          if (call) call.waiting = message.what;
        }
      },
      leave: () => {
        this.windows.delete(window);
        for (const call of this.running.values()) if (call.window === window) call.settle(failed('The Cutroom window was closed or loaded again while this was running. Look at how things are now with get_editor before you go on.'));
      },
    };
  }

  private welcome(window: Window, { projectId, tools }: Extract<WindowMessage, { type: 'window' }>): void {
    window.projectId = projectId;
    window.turn = ++this.turn;
    this.windows.add(window);
    if (tools && JSON.stringify(tools) !== JSON.stringify(this.file.value.tools)) void this.file.update((saved) => ({ ...saved, tools })).catch((error) => console.error('The tools could not be saved:', error));
    for (const arrived of [...this.arrivals]) arrived();
  }

  /** The one that was in front last. */
  private front(): Window | undefined {
    return [...this.windows].sort((a, b) => b.turn - a.turn)[0];
  }

  get openProject(): string | null {
    return this.front()?.projectId ?? null;
  }

  get hasWindow(): boolean {
    return this.windows.size > 0;
  }

  /** Resolves with false when no window shows this project in time. */
  shows(projectId: string, ms: number, signal?: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (shown: boolean) => {
        clearTimeout(timer);
        this.arrivals.delete(check);
        signal?.removeEventListener('abort', gone);
        resolve(shown);
      };
      const check = () => this.openProject === projectId && done(true);
      const gone = () => done(false);
      const timer = setTimeout(gone, ms);
      signal?.addEventListener('abort', gone, { once: true });
      this.arrivals.add(check);
      check();
    });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Calls

  seen(client: string): void {
    const quiet = !this.last || this.last.client !== client || Date.now() - this.last.at > 60_000;
    this.last = { client, at: Date.now() };
    if (quiet) this.tell();
  }

  /** Hands a call to the window in front. Slow ones answer in time with a way to go on waiting. */
  async call(client: string, name: string, input: unknown, signal?: AbortSignal): Promise<OutsideAnswer> {
    const window = this.front();
    if (!window) return failed('No Cutroom window is open. Call open_project to open one; list_projects shows what there is.');
    for (const [id, { askedAt }] of this.running) if (Date.now() - askedAt > REMEMBERED_MS) this.running.delete(id);
    const callId = `call_${randomBytes(5).toString('hex')}`;
    let settle!: Running['settle'];
    const answer = new Promise<OutsideAnswer>((resolve) => (settle = resolve));
    this.running.set(callId, { window, answer, settle, waiting: null, askedAt: Date.now() });
    window.send({ type: 'outside-call', callId, client, name, input });
    return this.wait(callId, signal);
  }

  async wait(callId: string, signal?: AbortSignal): Promise<OutsideAnswer> {
    const call = this.running.get(callId);
    if (!call) return failed(`Nothing is running under "${callId}". It may have been answered already.`);
    call.askedAt = Date.now();
    const stopped = () => this.stop(callId);
    signal?.addEventListener('abort', stopped, { once: true });
    let timer: NodeJS.Timeout | undefined;
    const patience = new Promise<null>((resolve) => (timer = setTimeout(resolve, this.patienceMs, null)));
    const answer = await Promise.race([call.answer, patience]);
    clearTimeout(timer);
    signal?.removeEventListener('abort', stopped);
    if (answer) {
      this.running.delete(callId);
      return answer;
    }
    call.askedAt = Date.now();
    const why = call.waiting ? `It waits for the person: ${call.waiting}. Tell them, because they may not be looking at Cutroom.` : 'It is still being worked on.';
    return { text: `Not finished yet. ${why}\nCall wait with callId "${callId}" to get the result.` };
  }

  private stop(callId: string): void {
    this.running.get(callId)?.window.send({ type: 'outside-stop', callId });
  }

  private tell(): OutsideStatus {
    const status = this.status();
    this.events.publish({ type: 'outside', status });
    return status;
  }
}
