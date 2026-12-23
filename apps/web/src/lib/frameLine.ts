/** The socket that carries the frames of an export or of a film to the server. */
import type { ExportAck } from '@cutroom/core';
import type { ExportSink } from '@cutroom/engine';
import { ApiFailure, offline, socketUrl } from './api';

/** Messages on their way without an answer. More would only fill up memory. */
const IN_FLIGHT = 3;

/** Every message is answered once it is written, which sets the pace. */
export class FrameLine implements ExportSink {
  /** The server answers the call itself, too: from then on the line belongs to this window. */
  private unanswered = 1;
  private readonly over = new AbortController();
  private readonly waiting: (() => void)[] = [];

  private constructor(private readonly socket: WebSocket) {
    socket.onmessage = ({ data }) => {
      const { error } = JSON.parse(data as string) as ExportAck;
      if (error) this.fail(error.code === 'closing' ? offline() : new ApiFailure(error.code, error.message, error.hint, 0));
      this.unanswered--;
      this.wake();
    };
    socket.onclose = () => this.fail(offline());
  }

  static async open(path: string, signal: AbortSignal): Promise<FrameLine> {
    const line = new FrameLine(new WebSocket(socketUrl(path)));
    signal.addEventListener('abort', () => line.fail(signal.reason as Error), { once: true, signal: line.signal });
    try {
      await line.end();
      return line;
    } catch (error) {
      line.close();
      throw error;
    }
  }

  /** Aborted when the server does not take any more, with the reason. */
  get signal(): AbortSignal {
    return this.over.signal;
  }

  async write(chunk: Uint8Array): Promise<void> {
    this.signal.throwIfAborted();
    this.socket.send(chunk as Uint8Array<ArrayBuffer>);
    this.unanswered++;
    await this.until(() => this.unanswered < IN_FLIGHT);
  }

  /** Resolves when the server has written everything. */
  end(): Promise<void> {
    return this.until(() => this.unanswered === 0);
  }

  close(): void {
    this.fail(new Error('Nothing more is sent.'));
    this.socket.close(1000);
  }

  private fail(error: Error): void {
    this.over.abort(error);
    this.wake();
  }

  private wake(): void {
    for (const go of this.waiting.splice(0)) go();
  }

  private async until(met: () => boolean): Promise<void> {
    for (;;) {
      this.signal.throwIfAborted();
      if (met()) return;
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
  }
}
