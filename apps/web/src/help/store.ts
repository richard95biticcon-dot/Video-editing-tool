import { create } from 'zustand';

/** Which page of the help is open: a chapter of the guide by its name, the keys, or the chapter that fits where somebody is. */
export const useHelp = create<{ page: string | null }>(() => ({ page: null }));

export const KEYS = 'keys';
export const HERE = 'here';

export const openHelp = (page = HERE): void => useHelp.setState({ page });
export const closeHelp = (): void => useHelp.setState({ page: null });
