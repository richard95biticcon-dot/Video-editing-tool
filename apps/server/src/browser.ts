import { spawn } from 'node:child_process';

/** Opens an address in the person's browser. Says whether there is one that could be asked. */
export function openBrowser(url: string): boolean {
  const [program, args] = process.platform === 'darwin' ? ['open', [url]] as const : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] as const : ['xdg-open', [url]] as const;
  if (program === 'xdg-open' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  spawn(program, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  return true;
}
