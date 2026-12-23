/** Lets the page handle input and draw. Unlike a timer, a message is not held back in a hidden tab. */
export function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

let clock: Worker | undefined;

/**
 * About a millisecond. The timers of a hidden page fire once a second, and later once a minute, which would stall an export. Those of a worker
 * keep their pace there, and let the processor rest in between.
 */
export function nap(): Promise<void> {
  if (typeof document === 'undefined' || !document.hidden) return new Promise((resolve) => setTimeout(resolve, 1));
  clock ??= new Worker(URL.createObjectURL(new Blob(['onmessage = ({ ports: [asked] }) => setTimeout(() => asked.postMessage(null), 1)'], { type: 'text/javascript' })));
  const { port1, port2 } = new MessageChannel();
  clock.postMessage(null, [port2]);
  return new Promise((resolve) => {
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
  });
}
