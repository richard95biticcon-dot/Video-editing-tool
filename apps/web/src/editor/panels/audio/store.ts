/** What the audio panel shows. It stays as it was left while other panels are open. */
import { create } from 'zustand';

interface AudioState {
  tab: 'mixer' | 'record' | 'music' | 'sounds';
  /** "default" is the one the computer uses by itself. */
  microphone: string;
  /** Whether the video is heard while a take is recorded. */
  hear: boolean;
  /** The kind of built-in music. Empty for the first on the list. */
  mood: string;
}

export const useAudio = create<AudioState>(() => ({ tab: 'mixer', microphone: 'default', hear: false, mood: '' }));
export const setAudio = useAudio.setState;
