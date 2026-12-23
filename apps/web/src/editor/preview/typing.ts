import { create } from 'zustand';

/** The text or the caption whose words are being typed over in the picture. */
export const useTyping = create<{ clipId: string | null }>()(() => ({ clipId: null }));
export const typeWords = (clipId: string | null): void => useTyping.setState({ clipId });
