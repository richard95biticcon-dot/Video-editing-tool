/** What is being typed to the copilot. Kept outside of the panel, so it is still there after looking at another tab. */
import { create } from 'zustand';
import { getProject } from '../../state/project';
import { send } from '../agent/chat';

export const useText = create<{ projectId: string; text: string; assetIds: string[] }>(() => ({ projectId: '', text: '', assetIds: [] }));

export const write = (fields: { text?: string; assetIds?: string[] }): void => {
  const projectId = getProject().id;
  useText.setState((s) => ({ ...(s.projectId === projectId ? s : { text: '', assetIds: [] }), ...fields, projectId }));
};

const now = () => {
  const { projectId, text, assetIds } = useText.getState();
  return projectId === getProject().id ? { text, assetIds } : { text: '', assetIds: [] };
};

export const attach = (ids: string[]): void => write({ assetIds: [...new Set([...now().assetIds, ...ids])] });

export const focus = (): void => void requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-copilot-input]')?.focus());

export function fill(text: string): void {
  write({ text });
  focus();
}

/** Sends what is there, with what was `said` after it. Nobody has read that yet. */
export function submit(said = ''): void {
  const { text, assetIds } = now();
  const whole = [text.trim(), said].filter(Boolean).join(' ');
  if (!whole && !assetIds.length) return;
  write({ text: '', assetIds: [] });
  send(whole, assetIds, !!said);
}

export const addSaid = (said: string): void => fill([now().text.trim(), said].filter(Boolean).join(' '));
