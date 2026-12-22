import { create } from 'zustand';
import { toast } from '../state/app';

/** The command search. It is one window for the whole project, opened by a key, a button or a menu. */
export const useCommandSearch = create<{ open: boolean }>(() => ({ open: false }));
export const closeSearch = (): void => useCommandSearch.setState({ open: false });

/** Menus and small panels are dialogs to a screen reader too, but close by themselves. */
const behindWindow = (): boolean => [...document.querySelectorAll('[role="dialog"][data-state="open"]')].some((one) => !one.closest('[data-radix-popper-content-wrapper]'));

export function openSearch(): void {
  if (behindWindow()) toast('Close this window first.', { detail: 'The search is about what is behind it.' });
  else useCommandSearch.setState({ open: true });
}

/** The key that opens it closes it as well. */
export const toggleSearch = (): void => (useCommandSearch.getState().open ? closeSearch() : openSearch());
