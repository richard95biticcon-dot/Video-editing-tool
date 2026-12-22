/** A very small test runner for pages opened by run.mjs. */
const tests: { name: string; fn: () => Promise<void> | void }[] = [];

export function test(name: string, fn: () => Promise<void> | void): void {
  tests.push({ name, fn });
}

export function assert(condition: unknown, message = 'expected a truthy value'): asserts condition {
  if (!condition) throw new Error(message);
}

export function near(actual: number, expected: number, tolerance: number, label = 'value'): void {
  if (!(Math.abs(actual - expected) <= tolerance)) throw new Error(`${label}: expected ${expected} ± ${tolerance}, got ${actual}`);
}

/** Written to the folder given with --shots, to look at with your own eyes. */
export async function shot(name: string, source: HTMLCanvasElement | OffscreenCanvas | Blob): Promise<void> {
  const blob =
    source instanceof Blob ? source : source instanceof OffscreenCanvas ? await source.convertToBlob() : await new Promise<Blob>((done) => source.toBlob((b) => done(b!)));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  await (globalThis as unknown as { __saveShot(name: string, base64: string): Promise<void> }).__saveShot(name, btoa(binary));
}

export async function runAll(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;
  for (const { name, fn } of tests) {
    const started = performance.now();
    try {
      await fn();
      passed++;
      console.log(`::  ok   ${name} (${Math.round(performance.now() - started)} ms)`);
    } catch (error) {
      failed++;
      console.log(`::  FAIL ${name}\n       ${(error as Error).stack ?? error}`);
    }
  }
  return { passed, failed };
}
