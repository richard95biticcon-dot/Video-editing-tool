import { z } from 'zod';
import type { RunOptions } from '../../state/project';
import type { PriceLine } from '../generate';

/** What a tool gives back. The text and pictures go to Claude; the rest lets the chat point at what was touched. */
export interface Answer {
  text: string;
  pictures?: Blob[];
  clipIds?: string[];
  /** Seconds on the timeline. */
  at?: number;
}

/** What a tool may use while a reply is being worked on. */
export interface Hands {
  signal: AbortSignal;
  /** Runs one of the app's own edits. Everything one reply edits is one undo step. */
  edit: (name: string, input: unknown) => { output: unknown; notes: string[] };
  /** The same for helpers that run edits themselves. */
  how: RunOptions;
  /** Asks about a price inside the chat. */
  approve: (title: string, lines: PriceLine[]) => Promise<boolean>;
  /** Takes back everything this reply changed. False when somebody has edited since. */
  startOver: () => boolean;
}

export interface CopilotTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  description: string;
  input: S;
  /** Shown in the chat while it runs and afterwards. */
  title: (input: z.output<S>) => string;
  run: (input: z.output<S>, hands: Hands) => Answer | string | Promise<Answer | string>;
}

export const tool = <S extends z.ZodObject>(definition: CopilotTool<S>): CopilotTool => ({ ...definition, input: definition.input.strict() }) as unknown as CopilotTool;

/** Media ids, clip ids and so on. */
export const id = z.string().min(1);

export const short = (text: string, max = 48): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};
