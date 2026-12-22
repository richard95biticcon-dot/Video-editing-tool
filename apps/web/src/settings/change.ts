import type { SettingsPatch } from '@cutroom/core';
import { api } from '../lib/api';
import { showError, useApp } from '../state/app';

/** Shows a new setting at once, and takes it back when it could not be saved. */
export async function change(patch: SettingsPatch): Promise<void> {
  const before = useApp.getState().settings;
  if (!before) return;
  const show = (settings: typeof before) => useApp.setState({ settings });
  show({ ...before, ...patch });
  try {
    show(await api.saveSettings(patch));
  } catch (error) {
    show(before);
    showError(error, 'That setting was not saved.');
  }
}
