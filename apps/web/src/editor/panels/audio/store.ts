/** What the audio panel shows. It stays as it was left while other panels are open. */
import { create } from 'zustand';
import { run } from '../../../state/project';
import { openLeft } from '../../../state/view';

interface AudioState {
  tab: 'mixer' | 'record' | 'music' | 'sounds';
  /** The track or sound group that shows everything in the mixer. One at a time, because the panel is low. */
  channel: string | null;
  /** Its name is about to be typed. */
  naming: boolean;
  /** "default" is the one the computer uses by itself. */
  microphone: string;
  /** Whether the video is heard while a take is recorded. */
  hear: boolean;
  /** The kind of built-in music. Empty for the first on the list. */
  mood: string;
}

export const useAudio = create<AudioState>(() => ({ tab: 'mixer', channel: null, naming: false, microphone: 'default', hear: false, mood: '' }));
export const setAudio = useAudio.setState;

/** Makes a sound group and shows it in the mixer, ready to be given a name. */
export function newSoundGroup(name = 'Group', trackIds: string[] = []): void {
  const made = run('add_sound_group', { name, trackIds });
  if (!made) return;
  setAudio({ tab: 'mixer', channel: made.output.groupId, naming: true });
  openLeft('audio');
}
