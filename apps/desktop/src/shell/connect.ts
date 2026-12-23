import type { ConnectBridge, ConnectState } from './bridge.ts';

declare global {
  interface Window {
    guildConnect?: ConnectBridge;
  }
}

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

const bridge = window.guildConnect;
const form = element<HTMLFormElement>('form');
const title = element('title');
const intro = element('intro');
const dataDir = element('data-dir');
const hostedText = element('hosted-text');
const modeChoice = element('modes');
const hostedFields = element('hosted-fields');
const urlInput = element<HTMLInputElement>('server-url');
const status = element('status');
const submit = element<HTMLButtonElement>('submit');
const cancel = element<HTMLButtonElement>('cancel');
const modes = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="mode"]'));

let firstRun = false;
let busy = false;
/** Only the local edition can run on this computer; every other build is a client of a community and only asks for its address. */
let localAvailable = false;

function selectedMode(): 'standalone' | 'hosted' {
  if (!localAvailable) return 'hosted';
  return modes.find((input) => input.checked)?.value === 'standalone' ? 'standalone' : 'hosted';
}

function setStatus(text: string, tone: 'neutral' | 'error' | 'success' = 'neutral'): void {
  status.textContent = text;
  status.dataset.tone = tone;
  if (tone === 'error') urlInput.setAttribute('aria-invalid', 'true');
  else urlInput.removeAttribute('aria-invalid');
}

function setBusy(next: boolean): void {
  busy = next;
  submit.disabled = next;
  for (const input of modes) input.disabled = next;
  urlInput.readOnly = next;
}

function showMode(focus: boolean): void {
  const hosted = selectedMode() === 'hosted';
  hostedFields.hidden = !hosted;
  setStatus('');
  if (hosted && focus) urlInput.focus();
}

function render(state: ConnectState): void {
  firstRun = state.firstRun;
  localAvailable = state.localAvailable;
  document.title = state.firstRun ? `Welcome to ${state.name}` : 'Connection';
  title.textContent = state.firstRun ? `Welcome to ${state.name}` : 'Connection';
  if (localAvailable) {
    intro.textContent = state.firstRun
      ? 'How would you like to use it? You can change this later from the menu.'
      : `Where ${state.name} keeps your account and your progress.`;
    dataDir.textContent = `Data folder: ${state.dataDir}`;
    hostedText.textContent = `Sign in to a ${state.name} server that a team or community hosts. Your account and progress live there.`;
  } else {
    intro.textContent = state.firstRun
      ? 'Enter the address of your community. You then sign in with your account there; your lessons and your progress stay on its server.'
      : `The community this app opens. Your account and your progress live on its server.`;
  }
  modeChoice.hidden = !localAvailable;
  submit.textContent = state.firstRun ? 'Continue' : 'Save';
  cancel.textContent = state.firstRun ? 'Quit' : 'Cancel';
  urlInput.value = state.serverUrl;
  for (const input of modes) input.checked = localAvailable && input.value === state.mode;
  showMode(false);
  if (localAvailable) (modes.find((input) => input.checked) ?? modes[0])?.focus();
  else urlInput.focus();
}

async function save(): Promise<void> {
  if (!bridge || busy) return;
  const mode = selectedMode();
  setBusy(true);
  setStatus(mode === 'hosted' ? 'Checking the address…' : 'Starting…');
  try {
    const result = await bridge.save(mode === 'hosted' ? { mode, serverUrl: urlInput.value } : { mode });
    if (result.ok) {
      // The main process closes this window and opens the product.
      setStatus('Connected.', 'success');
      return;
    }
    setStatus(result.message, 'error');
    if (mode === 'hosted') urlInput.focus();
  } catch {
    setStatus('Something went wrong. Please try again.', 'error');
  }
  setBusy(false);
}

for (const input of modes) input.addEventListener('change', () => showMode(true));
urlInput.addEventListener('input', () => setStatus(''));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  void save();
});
cancel.addEventListener('click', () => bridge?.cancel());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !firstRun && !busy) bridge?.cancel();
});

if (bridge) {
  void bridge.state().then(render);
} else {
  setStatus('This page only works inside the desktop app.', 'error');
  submit.disabled = true;
}
