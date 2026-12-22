/**
 * Shares the processor between ffmpeg runs. The most urgent task goes first, so importing fifty files gives fifty
 * posters and waveforms before the first long encode, and heavy encodes never take every place.
 */
export const PRIORITY = { poster: 0, sound: 1, analysis: 2, thumbs: 3, proxy: 4, mezzanine: 5, matte: 5 } as const;

interface Waiting {
  priority: number;
  heavy: boolean;
  start(): void;
}

export class Pool {
  private readonly waiting: Waiting[] = [];
  private heavyRunning = 0;
  private lightRunning = 0;
  private readonly heavyLimit: number;
  private readonly lightLimit: number;

  constructor(processors: number) {
    // One encode already keeps about three cores busy.
    this.heavyLimit = Math.max(1, Math.round(processors / 4));
    this.lightLimit = Math.max(1, Math.round(processors / 2));
  }

  run<T>(task: () => Promise<T>, { priority, signal }: { priority: number; signal?: AbortSignal }): Promise<T> {
    const heavy = priority >= PRIORITY.proxy;
    return new Promise<T>((resolve, reject) => {
      const entry: Waiting = {
        priority,
        heavy,
        start: () => {
          signal?.removeEventListener('abort', leave);
          if (heavy) this.heavyRunning++;
          else this.lightRunning++;
          task().then(resolve, reject).finally(() => {
            if (heavy) this.heavyRunning--;
            else this.lightRunning--;
            this.next();
          });
        },
      };
      const leave = () => {
        const index = this.waiting.indexOf(entry);
        if (index >= 0) this.waiting.splice(index, 1);
        reject(signal!.reason);
      };
      if (signal?.aborted) return leave();
      signal?.addEventListener('abort', leave, { once: true });
      const before = this.waiting.findIndex((w) => w.priority > priority);
      this.waiting.splice(before < 0 ? this.waiting.length : before, 0, entry);
      this.next();
    });
  }

  private next(): void {
    for (const heavy of [false, true]) {
      while (heavy ? this.heavyRunning < this.heavyLimit : this.lightRunning < this.lightLimit) {
        const index = this.waiting.findIndex((w) => w.heavy === heavy);
        if (index < 0) break;
        this.waiting.splice(index, 1)[0]!.start();
      }
    }
  }
}
