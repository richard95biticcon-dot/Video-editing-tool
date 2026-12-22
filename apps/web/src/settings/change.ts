import type { SettingsPatch } from '@cutroom/core';
import { api } from '../lib/api';
import { showError, useApp } from '../state/app';

/** Shows a new setting at once, and takes it back when it could not be saved. */
export async function change(patch: SettingsPatch): Promise<void> {
  const before = useApp.getState().settings;
  if (!before) return;
  useApp.setState({ settings: { ...before, ...patch, defaults: { ...before.defaults, ...patch.defaults } } });
  try {
    useApp.setState({ settings: await api.saveSettings(patch) });
  } catch (error) {
    useApp.setState({ settings: before });
    showError(error, 'That setting was not saved.');
  }
}
