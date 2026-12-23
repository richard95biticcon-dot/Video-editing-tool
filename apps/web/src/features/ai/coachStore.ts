import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AiConnectionKind, CoachChatInput, CoachDoneEvent, CoachMessage, CoachMessageStatus, CoachStartEvent, CoachStreamEvent } from '@guild/shared/ai';
import { ApiError, api } from '@/lib/api.ts';
import { useAuth } from '@/lib/auth.tsx';
import { aiKeys, balanceAfterFailure, refreshAiAccount } from './api.ts';

/**
 * Coach replies in flight.
 *
 * A reply streams for a while, and the member may move between pages meanwhile (a new conversation gets its
 * own URL as soon as the server has created it). So the stream does not live in a component: it lives here,
 * keyed by a "slot", and any component can show the slot's turn. Slots:
 *
 *   coach:new        the composer on /coach, before the conversation exists
 *   conv:<id>        one conversation
 *   lesson:<lesson>  the coach docked under a lesson
 */

export type TurnPhase = 'sending' | 'streaming' | 'done' | 'stopped' | 'error';

export interface LiveTurn {
  phase: TurnPhase;
  /** what the member sent */
  userText: string;
  conversationId: string | null;
  userMessage: CoachMessage | null;
  assistantMessageId: string | null;
  /** the reply so far */
  text: string;
  connection: AiConnectionKind | null;
  done: CoachDoneEvent | null;
  error: ApiError | null;
}

interface Entry {
  turn: LiveTurn;
  controller: AbortController;
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

const notify = (): void => listeners.forEach((listener) => listener());

function update(slot: string, entry: Entry, patch: Partial<LiveTurn>): void {
  // The same entry may have been moved to another slot meanwhile: write to wherever it lives now.
  const current = [...entries].find(([, value]) => value === entry)?.[0] ?? slot;
  entry.turn = { ...entry.turn, ...patch };
  entries.set(current, entry);
  notify();
}

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';

/** How often streamed text is pushed to the screen. Rendering Markdown on every token would be wasteful. */
const FLUSH_MS = 40;

async function run(slot: string, entry: Entry, input: CoachChatInput): Promise<void> {
  let buffered = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (buffered === '') return;
    const text = entry.turn.text + buffered;
    buffered = '';
    update(slot, entry, { text, phase: 'streaming' });
  };

  try {
    const events = api.stream<CoachStreamEvent['data']>('/ai/chat', { body: input, signal: entry.controller.signal });
    for await (const event of events as AsyncGenerator<CoachStreamEvent>) {
      if (event.event === 'start') {
        const start: CoachStartEvent = event.data;
        update(slot, entry, {
          phase: 'streaming',
          conversationId: start.conversation.id,
          userMessage: start.userMessage,
          assistantMessageId: start.assistantMessageId,
          connection: start.connection,
        });
      } else if (event.event === 'delta') {
        buffered += event.data.text;
        timer ??= setTimeout(flush, FLUSH_MS);
      } else if (event.event === 'done') {
        flush();
        update(slot, entry, { phase: 'done', done: event.data, text: event.data.message.content, conversationId: event.data.conversation.id });
        return;
      }
    }
    flush();
    // The stream closed without a final event: the connection dropped mid-reply.
    if (entry.turn.phase !== 'done') {
      update(slot, entry, { phase: 'error', error: new ApiError('network', 'The connection dropped before the coach finished. Please try again.') });
    }
  } catch (error) {
    flush();
    if (isAbort(error) || entry.controller.signal.aborted) {
      update(slot, entry, { phase: 'stopped' });
    } else {
      update(slot, entry, { phase: 'error', error: error instanceof ApiError ? error : new ApiError('internal', 'Something went wrong. Please try again.') });
    }
  }
}

export const coachStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: (slot: string): LiveTurn | null => entries.get(slot)?.turn ?? null,
  isBusy(slot: string): boolean {
    const phase = entries.get(slot)?.turn.phase;
    return phase === 'sending' || phase === 'streaming';
  },
  /** Sends a message in `slot`. Does nothing while the slot is still waiting for a reply. */
  send(slot: string, input: CoachChatInput): void {
    if (coachStore.isBusy(slot)) return;
    const entry: Entry = {
      controller: new AbortController(),
      turn: {
        phase: 'sending',
        userText: input.message,
        conversationId: input.conversationId ?? null,
        userMessage: null,
        assistantMessageId: null,
        text: '',
        connection: null,
        done: null,
        error: null,
      },
    };
    entries.set(slot, entry);
    notify();
    void run(slot, entry, input);
  },
  /** Stops the reply; the server cancels the request to the model and keeps what was written. */
  stop(slot: string): void {
    const entry = entries.get(slot);
    if (entry && coachStore.isBusy(slot)) entry.controller.abort();
  },
  clear(slot: string): void {
    if (coachStore.isBusy(slot)) return;
    if (entries.delete(slot)) notify();
  },
  /** Gives a turn its permanent home once the conversation has an id. */
  move(from: string, to: string): void {
    const entry = entries.get(from);
    if (!entry || from === to) return;
    entries.delete(from);
    entries.set(to, entry);
    notify();
  },
  /** For tests: forget everything. */
  reset(): void {
    for (const entry of entries.values()) entry.controller.abort();
    entries.clear();
    notify();
  },
};

export const conversationSlot = (conversationId: string): string => `conv:${conversationId}`;
export const NEW_CONVERSATION_SLOT = 'coach:new';
export const lessonSlot = (lessonId: string): string => `lesson:${lessonId}`;

export interface CoachTurnApi {
  turn: LiveTurn | null;
  busy: boolean;
  send: (input: CoachChatInput) => void;
  stop: () => void;
  /** Forget a finished or failed turn (after its error was shown, say). */
  dismiss: () => void;
  /** Hand the turn over to another slot (a new conversation that just received its id). */
  moveTo: (slot: string) => void;
}

/**
 * The live turn of one slot, plus what has to happen around it: when a reply ends, the cached conversation,
 * the conversation lists and the credit balance are brought up to date.
 */
export function useCoachTurn(slot: string): CoachTurnApi {
  const queryClient = useQueryClient();
  const { patchUser, user } = useAuth();
  // Turns belong to a member: someone else signing in on this device must never see them.
  const owner = user?.id ?? 'anonymous';
  const key = `${owner}/${slot}`;
  const turn = useSyncExternalStore(
    coachStore.subscribe,
    () => coachStore.get(key),
    () => null,
  );
  const settled = useRef<LiveTurn | null>(null);

  const phase = turn?.phase;
  const conversationId = turn?.conversationId ?? null;
  useEffect(() => {
    if (!turn || settled.current === turn) return;
    if (phase !== 'done' && phase !== 'stopped' && phase !== 'error') return;
    settled.current = turn;
    const refresh = (): void => {
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations });
      if (conversationId) void queryClient.invalidateQueries({ queryKey: aiKeys.conversation(conversationId) });
      refreshAiAccount(queryClient);
    };
    if (phase === 'done' && turn.done) {
      // Show the new balance at once; the server's own update follows over the realtime stream.
      if (turn.done.connection === 'platform') patchUser({ aiCredits: turn.done.credits.balance });
      refresh();
      return;
    }
    if (phase === 'error') {
      // A reply that failed after the model had run was still charged, and says what is left.
      const balance = balanceAfterFailure(turn.error);
      if (balance !== null) patchUser({ aiCredits: balance });
      refresh();
      return;
    }
    // Stopped: give the server a moment to store the partial reply before asking for it.
    const timer = setTimeout(refresh, 700);
    return () => clearTimeout(timer);
  }, [turn, phase, conversationId, queryClient, patchUser]);

  const send = useCallback((input: CoachChatInput) => coachStore.send(key, input), [key]);
  const stop = useCallback(() => coachStore.stop(key), [key]);
  const dismiss = useCallback(() => coachStore.clear(key), [key]);
  const moveTo = useCallback((target: string) => coachStore.move(key, `${owner}/${target}`), [key, owner]);
  return { turn, busy: phase === 'sending' || phase === 'streaming', send, stop, dismiss, moveTo };
}

/** A message as the thread shows it: a stored message, or one that is still being sent or written. */
export interface ThreadMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status: CoachMessageStatus | 'streaming';
  credits: number;
  /** why a truncated reply ended, when known */
  truncatedBy?: 'credits' | 'length' | null;
}

/** Stored messages plus the live turn, without showing anything twice. */
export function threadMessages(stored: ReadonlyArray<CoachMessage>, turn: LiveTurn | null): ThreadMessage[] {
  const list: ThreadMessage[] = stored.map((message) => ({ ...message }));
  if (!turn || turn.phase === 'error') return list;
  const known = new Set(stored.map((message) => message.id));

  if (!turn.userMessage || !known.has(turn.userMessage.id)) {
    list.push({ id: turn.userMessage?.id ?? 'pending-user', role: 'user', content: turn.userText, status: 'complete', credits: 0 });
  }
  if (turn.phase === 'sending' || turn.phase === 'streaming') {
    list.push({ id: turn.assistantMessageId ?? 'pending-assistant', role: 'assistant', content: turn.text, status: 'streaming', credits: 0 });
  } else if (turn.phase === 'done' && turn.done) {
    const existing = list.find((message) => message.id === turn.done?.message.id);
    if (existing) existing.truncatedBy = turn.done.truncatedBy;
    else list.push({ ...turn.done.message, truncatedBy: turn.done.truncatedBy });
  } else if (turn.phase === 'stopped' && !(turn.assistantMessageId && known.has(turn.assistantMessageId))) {
    list.push({ id: turn.assistantMessageId ?? 'pending-assistant', role: 'assistant', content: turn.text, status: 'stopped', credits: 0 });
  }
  return list;
}
