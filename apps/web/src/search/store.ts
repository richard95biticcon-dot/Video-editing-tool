import { create } from 'zustand';
import { toast } from '../state/app';

/** The command search. It is one window for the whole project, opened by a key, a button or a menu. `query`: what it begins with. */
export const useCommandSearch = create<{ open: boolean; query: string }>(() => ({ open: false, query: '' }));
export const closeSearch = (): void => useCommandSearch.setState({ open: false });

/** What had the keyboard before the search took it. */
let before: Element | null = null;
export function giveBack(): void {
  if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
  before = null;
}

/** Menus and small panels are dialogs to a screen reader too, but close by themselves. */
const behindWindow = (): boolean => [...document.querySelectorAll('[role="dialog"][data-state="open"]')].some((one) => !one.closest('[data-radix-popper-content-wrapper]'));

/** From a panel in which somebody looked for something that is elsewhere in the app. */
export function searchFor(query: string): void {
  if (behindWindow()) toast('Close this window first.', { detail: 'The search is about what is behind it.' });
  else {
    before = document.activeElement;
    useCommandSearch.setState({ open: true, query });
  }
}
export const openSearch = (): void => searchFor('');

/** The key that opens it closes it as well. */
export const toggleSearch = (): void => (useCommandSearch.getState().open ? closeSearch() : openSearch());
