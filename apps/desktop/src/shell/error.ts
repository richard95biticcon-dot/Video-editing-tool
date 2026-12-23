import type { DesktopBridge } from './bridge.ts';

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

// Declared locally (not on Window): the web app declares its own, looser type for the same global.
const bridge = (window as unknown as { guildDesktop?: DesktopBridge }).guildDesktop;
const params = new URLSearchParams(window.location.search);
const kind = params.get('kind') === 'standalone' ? 'standalone' : 'hosted';
const target = params.get('target') ?? '';
const detail = params.get('detail') ?? '';

const title = element('title');
const message = element('message');
const detailBox = element('detail');
const retry = element<HTMLButtonElement>('retry');
const settings = element<HTMLButtonElement>('settings');

if (kind === 'hosted') {
  const heading = target ? `Cannot reach ${target}` : 'Cannot reach the community';
  document.title = heading;
  title.textContent = heading;
  message.textContent =
    'Check your internet connection, or whether the community has moved to another address. Your account and progress are safe on its server.';
} else {
  document.title = 'The app could not start';
  title.textContent = 'The app could not start';
  message.textContent = 'The built-in server did not start. The details are below and in the log file (Help, then Show Logs).';
}

if (detail) {
  detailBox.textContent = detail;
  detailBox.hidden = false;
}

retry.addEventListener('click', () => {
  retry.disabled = true;
  bridge?.retry();
  // If the retry fails, this page is loaded again; if nothing happens at all, let the member try once more.
  setTimeout(() => (retry.disabled = false), 4000);
});
// A build that belongs to one community has no connection to change.
const openConnectionSettings = bridge?.openConnectionSettings;
if (openConnectionSettings) settings.addEventListener('click', () => openConnectionSettings());
else settings.hidden = true;
// Back online: try again without being asked.
if (kind === 'hosted') window.addEventListener('online', () => bridge?.retry());
retry.focus();
