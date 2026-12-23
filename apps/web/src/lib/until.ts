/** Looks again whenever something changes, until it is so. */
export function until(subscribe: (listen: () => void) => () => void, met: () => boolean, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = () => met() && finish(resolve);
    const stopped = () => finish(() => reject(new DOMException('Stopped waiting', 'AbortError')));
    const finish = (end: () => void) => {
      unsubscribe();
      signal.removeEventListener('abort', stopped);
      end();
    };
    const unsubscribe = subscribe(check);
    signal.addEventListener('abort', stopped, { once: true });
    if (signal.aborted) stopped();
    else check();
  });
}
