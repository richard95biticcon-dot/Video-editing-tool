import { unmarked } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import type { RunOptions } from '../../state/project';
import type { Approve } from '../generate';

/** What a tool gives back. The text and pictures go to Claude; the rest lets the chat point at what was touched. */
export interface Answer {
  text: string;
  pictures?: Blob[];
  clipIds?: string[];
  /** Seconds on the timeline. */
  at?: number;
}

export interface Plan {
  title: string;
  steps: string[];
  cost?: string;
}

/** Something the brand could remember, with the words of the person it comes from, and the rule whose place it takes. */
export interface Suggestion {
  rule: string;
  said: string;
  instead?: string;
}

/** What a tool may use while a reply is being worked on. */
export interface Hands {
  signal: AbortSignal;
  /** Runs one of the app's own edits. Everything one reply edits is one undo step. */
  edit: (name: string, input: unknown) => { output: unknown; notes: string[] };
  /** The same for helpers that run edits themselves. */
  how: RunOptions;
  /** Asks about a price inside the chat. */
  approve: Approve;
  /** Only in the chat: asks whether addresses may be opened that nobody has named, see addresses.ts. */
  mayOpen?: (addresses: string[]) => Promise<boolean>;
  /** Shows a plan inside the chat and waits. `wish` is what the person wrote instead of agreeing. */
  propose: (plan: Plan) => Promise<{ yes: boolean; wish?: string }>;
  /** Only in the chat: what the person typed in it, and a way to ask whether the brand should remember something. */
  memory?: { typed: () => string[]; asked: () => (Suggestion & { answer: 'open' | 'yes' | 'no' })[]; ask: (suggestion: Suggestion) => void };
  /** Only when an assistant outside of the app calls: its name, and a way to tell it what the person has to do now. Whoever chats here sees that on the screen. */
  outside?: { client: string; waitsFor: (what: string) => void };
  /** True while the person wants to see a plan first and has not agreed to one. */
  held: () => boolean;
  /** Takes back everything this reply changed. False when somebody has edited since. */
  startOver: () => boolean;
}

export interface CopilotTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  description: string;
  input: S;
  /** It adds to the project or spends money, so it waits for the plan when the person wants to see one. */
  changes?: boolean;
  /** Shown in the chat while it runs and afterwards. */
  title: (input: z.output<S>) => string;
  run: (input: z.output<S>, hands: Hands) => Answer | string | Promise<Answer | string>;
}

export const tool = <S extends z.ZodObject>(definition: CopilotTool<S>): CopilotTool => ({ ...definition, input: definition.input.strict() }) as unknown as CopilotTool;

export const planFirst = (): ApiFailure => new ApiFailure('plan_first', 'Not done yet: the person wants to see a plan before anything changes.', 'Call propose_plan. When they agree, make this call again.', 409);

/** Media ids, clip ids and so on. */
export const id = z.string().min(1);

export const short = (text: string, max = 48): string => {
  const line = unmarked(text.replace(/\s+/g, ' ').trim());
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

/** What went wrong and what to do about it, as sentences. */
export function inSentences({ message = 'It did not work.', hint }: { message?: string; hint?: string | undefined }): string {
  return [/[.!?]$/.test(message) ? message : `${message}.`, hint].filter(Boolean).join(' ');
}
