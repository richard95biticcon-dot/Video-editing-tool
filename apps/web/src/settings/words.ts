const LIST = new Intl.ListFormat('en', { type: 'conjunction' });

/** "a, b, and c" */
export const inWords = (names: string[]): string => LIST.format(names);
