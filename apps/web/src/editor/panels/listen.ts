/** Finding the beats of a piece of music. The server measures them, which is free. */
import { create } from 'zustand';
import { measure } from '../../ai/actions';
import { showError, toast } from '../../state/app';
import { getProject } from '../../state/project';

/** Files that are being listened to for their beats. */
export const useListening = create<Record<string, boolean>>(() => ({}));

export async function findBeats(assetId: string): Promise<boolean> {
  if (useListening.getState()[assetId]) return false;
  useListening.setState({ [assetId]: true });
  try {
    const { beats, bpm, name } = await measure(assetId, ['beats']);
    if (beats?.length) return true;
    toast(`No steady beat in "${name}".`, { detail: bpm ? `It runs at about ${Math.round(bpm)} beats a minute, but no single beat stands out.` : 'Try music with drums.' });
  } catch (error) {
    showError(error, `Could not listen to "${getProject().assets[assetId]?.name ?? 'the music'}".`);
  } finally {
    useListening.setState({ [assetId]: false });
  }
  return false;
}
