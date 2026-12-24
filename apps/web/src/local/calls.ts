/**
 * Calls into a web worker as if it were a module: arguments go in, progress comes back, then the result or the reason why not.
 * Both ends are here so they cannot drift apart.
 */

/** What a job inside a worker can tell the page while it runs. */
export interface Tell {
  /** 0..1, or null while it cannot be measured. */
  progress: (share: number | null, message?: string) => void;
  /** Marks buffers and bitmaps in a result to be handed over instead of copied. */
  give: <T>(value: T, ...parts: Transferable[]) => T;
}

/** A reason a person can read, thrown inside a worker. */
export class Refusal extends Error {
  constructor(
    message: string,
    readonly hint: string,
    readonly code = 'refused',
  ) {
    super(message);
  }
}

export interface Reason {
  message: string;
  hint?: string;
  /** Absent when nobody foresaw it and the message is the browser's own. */
  code?: string;
}

type Jobs = Record<string, (tell: Tell, ...args: never[]) => unknown>;
type Given<Job> = Job extends (tell: Tell, ...args: infer Args) => unknown ? Args : never;

interface Question {
  id: number;
  name: string;
  args: never[];
}

type Answer = { id: number } & ({ share: number | null; message?: string } | { result: unknown } | { reason: Reason });

/** The worker's end. */
export function serve(jobs: Jobs): void {
  self.onmessage = async ({ data }: MessageEvent<Question>) => {
    const { id, name, args } = data;
    const parts: Transferable[] = [];
    const answer = (value: Answer, transfer: Transferable[] = []) => self.postMessage(value, { transfer });
    const tell: Tell = {
      progress: (share, message) => answer({ id, share, ...(message ? { message } : {}) }),
      give: (value, ...more) => {
        parts.push(...more);
        return value;
      },
    };
    try {
      answer({ id, result: await jobs[name]!(tell, ...args) }, parts);
    } catch (error) {
      const { message, hint, code } = error as Partial<Refusal>;
      answer({ id, reason: { message: message ?? String(error), ...(error instanceof Refusal ? { hint: hint!, code: code! } : {}) } });
    }
  };
}

/** The page's end. */
export interface Remote<J extends Jobs> {
  call: <K extends keyof J & string>(name: K, args: Given<J[K]>, progress?: Tell['progress']) => Promise<Awaited<ReturnType<J[K]>>>;
  /** Stops at once, whatever it is doing, and frees all of its memory. */
  end: (reason?: unknown) => void;
}

export function connect<J extends Jobs>(worker: Worker, explain: (reason: Reason) => Error): Remote<J> {
  const waiting = new Map<number, { resolve: (value: never) => void; reject: (reason: unknown) => void; progress: Tell['progress'] | undefined }>();
  let count = 0;
  const end = (reason: unknown = new DOMException('Stopped', 'AbortError')) => {
    worker.terminate();
    for (const { reject } of waiting.values()) reject(reason);
    waiting.clear();
  };
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    const call = waiting.get(data.id);
    if (!call) return;
    if ('share' in data) {
      call.progress?.(data.share, data.message);
      return;
    }
    waiting.delete(data.id);
    if ('reason' in data) call.reject(explain(data.reason));
    else call.resolve(data.result as never);
  };
  worker.onerror = (event) => end(explain({ message: event.message || 'The worker could not be started.' }));
  return {
    call: (name, args, progress) =>
      new Promise((resolve, reject) => {
        const id = ++count;
        waiting.set(id, { resolve, reject, progress });
        worker.postMessage({ id, name, args });
      }),
    end,
  };
}
