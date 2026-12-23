/** What the text panel shows. It stays as it was left while other panels are open. */
import { create } from 'zustand';
import { perProject } from '../../../state/perProject';
import type { Idea, Purpose } from './ideas';

interface TextState {
  tab: 'styles' | 'ideas';
  /** The style of the project whose settings are open. */
  styling: string | null;
  /** Typed once, shown in every style. */
  words: string;
  purpose: Purpose;
  /** What the person said the titles should be about. */
  about: string;
  /** What ideas are placed in, for every purpose: a preset, or the id of a style of the project. */
  styles: Record<Purpose, string>;
  /** Written by the AI, by project and purpose. Newest first. */
  written: Record<string, Idea[]>;
  /** The key in `written` that is being written right now. */
  writing: string | null;
}

export const useText = create<TextState>(() => ({ tab: 'styles', styling: null, words: '', purpose: 'hook', about: '', styles: { hook: 'headline', offer: 'price', cta: 'button' }, written: {}, writing: null }));
export const setText = useText.setState;
perProject(useText, 'styling', 'words', 'about', 'styles', 'written');
